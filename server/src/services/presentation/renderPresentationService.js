/**
 * Render orchestration (Phase 4): plan → renderer → validation → storage →
 * record.
 *
 * `runGeneration` handles work accepted by
 * `POST /api/presentations/:id/generate`.
 *
 * Responsibilities:
 *   - load the source documents (already extracted — no re-parsing) and
 *     pre-resolve image bytes from the stored uploads;
 *   - call the deterministic renderer with the theme for the presentation;
 *   - use a worker thread for rendering and ZIP/XML validation;
 *   - write the validated buffer and mark the record `generated`.
 */
import fsp from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import JSZip from 'jszip';
import Presentation from '../../models/Presentation.js';
import UploadedFile from '../../models/UploadedFile.js';
import DocumentContent from '../../models/DocumentContent.js';
import Project from '../../models/Project.js';
import logger from '../../utils/logger.js';
import env from '../../config/env.js';
import { EXTENSION_KINDS, RENDERER_VERSION } from '../../config/constants.js';
import storageService from '../storageService.js';
import { loadVisualExport } from '../visualAssets/catalogService.js';
import { pinnedPictures } from './design/ownedPictures.js';
import { resolveTheme } from './pptx/pptxTheme.js';
import { inspectOfficeArchive } from '../parsers/officeArchive.js';
import { createWorkQueue } from '../durableWork.js';
import { checkpointFingerprint, readSnapshotSources, sameSourceRevisions, versionFence } from './presentationSnapshots.js';
import { artifactChecksum, matchesExportIdentity } from './exportIdentity.js';
import { sourceRevisionsFor } from './quality/qualityFreshness.js';

/** Embedded images above this size are skipped (keeps decks bounded). */
const MAX_IMAGE_BYTES_FOR_EMBED = 8 * 1024 * 1024;
/** Total images resolved for one deck. */
const MAX_IMAGES_PER_DECK = 24;

/** User-safe generation failure message — never a stack, path or payload. */
function generationErrorMessage(error) {
  if (error.code === 'GENERATION_VALIDATION') return error.message;
  return 'The PowerPoint file could not be generated. Please try again.';
}

function renderInWorker(input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pptx/pptxWorker.js', import.meta.url), {
      workerData: { input, maxFileSizeBytes: env.generation.maxGenerationFileSize },
    });
    const timer = setTimeout(() => {
      worker.terminate().catch(() => {});
      reject(new Error('PPTX renderer exceeded its deadline.'));
    }, 120_000);
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`PPTX worker exited without a result (${code}).`));
    });
  });
}

class GenerationValidationError extends Error {
  constructor(message) {
    super(message);
    this.code = 'GENERATION_VALIDATION';
  }
}

/** Read one stored file as base64 (null when missing/unreadable). */
async function readImage(storagePath, maxBytes) {
  try {
    return await storageService.read(storagePath, maxBytes);
  } catch {
    return null;
  }
}

/** List `word/media/*` or `ppt/media/*` entries of a stored Office file. */
async function officeMediaEntries(storagePath, prefix) {
  try {
    const zip = await storageService.withLocalFile(storagePath, env.upload.maxFileSizeBytes, async (filePath) => {
      await inspectOfficeArchive(filePath);
      return JSZip.loadAsync(await fsp.readFile(filePath));
    });
    const entries = Object.keys(zip.files)
      .filter((name) => name.startsWith(prefix) && !zip.files[name].dir)
      .sort();
    return { zip, entries };
  } catch {
    return { zip: null, entries: [] };
  }
}

/**
 * Resolve the bytes for each extracted image of one document.
 * Returns an array aligned with `document.images` (null where unresolved).
 *
 *   image uploads  → the stored file itself (it IS the image)
 *   docx / pptx    → embedded media matched by content type (+ size for docx)
 *   anything else  → unresolved (the renderer raises MISSING_IMAGE)
 */
async function resolveImageBytes(file, document, budget) {
  const images = document.images || [];
  const result = images.map(() => null);
  if (!file || images.length === 0 || budget.remaining <= 0) return result;

  const kind = EXTENSION_KINDS[file.extension] || file.extension;
  const take = (index, contentType, buffer) => {
    if (!buffer || budget.remaining <= 0 || buffer.length > budget.bytes) return;
    result[index] = { contentType, data: buffer.toString('base64') };
    budget.remaining -= 1;
    budget.bytes -= buffer.length;
  };

  if (kind === 'png' || kind === 'jpeg' || kind === 'webp') {
    const data = await readImage(file.storagePath, Math.min(budget.bytes, MAX_IMAGE_BYTES_FOR_EMBED));
    if (data) take(0, images[0].contentType, data);
    return result;
  }

  if (kind === 'docx' || kind === 'pptx') {
    const prefix = kind === 'docx' ? 'word/media/' : 'ppt/media/';
    const { zip, entries } = await officeMediaEntries(file.storagePath, prefix);
    if (!zip) return result;

    // Walk the embedded media once, matching each entry to the first image
    // metadata it fits (content type, plus exact byte size for .docx, where
    // the parser recorded it). Order stays deterministic.
    const pending = images
      .map((image, index) => ({ image, index }))
      .filter(({ image, index }) => !result[index] && image.contentType);

    for (const name of entries) {
      if (pending.length === 0 || budget.remaining <= 0 || budget.bytes <= 0) break;
      const contentType = mediaTypeOf(name);
      if (!contentType) continue;

      const buffer = await readMediaBuffer(zip, name, Math.min(budget.bytes, MAX_IMAGE_BYTES_FOR_EMBED));
      if (!buffer) continue;

      const position = pending.findIndex(({ image }) => {
        const wanted = String(image.contentType || '').toLowerCase();
        if (wanted && wanted !== contentType) return false;
        if (kind === 'docx' && image.size && buffer.length !== image.size) return false;
        return true;
      });
      if (position === -1) continue;

      const [match] = pending.splice(position, 1);
      take(match.index, match.image.contentType || contentType, buffer);
    }
  }

  return result;
}

function mediaTypeOf(name) {
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'gif') return 'image/gif';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'bmp') return 'image/bmp';
  return '';
}

async function readMediaBuffer(zip, name, maxBytes) {
  try {
    const entry = zip.file(name);
    if (!entry) return null;
    if ((entry._data?.uncompressedSize ?? 0) > maxBytes) return null;
    const buffer = await entry.async('nodebuffer');
    if (buffer.length > maxBytes) return null;
    return buffer;
  } catch {
    return null;
  }
}

/**
 * Build the renderer's `sourceDocuments` from the stored records.
 * Only what the renderer needs is carried over (no text blocks, no stats),
 * and image bytes are resolved once here — the renderer never touches disk.
 */
export async function loadSourceDocuments(presentation, { includeImages = presentation.plan.slides.some(({ type, design }) => type === 'image' && !design),
  includeRevision = false, fileIds = (presentation.sourceFiles || []).map(String) } = {}) {
  if (fileIds.length === 0) return [];

  const [files, documents] = await Promise.all([
    includeImages ? UploadedFile.find({ _id: { $in: fileIds }, project: presentation.project }).select('extension storagePath').lean() : [],
    DocumentContent.find({ project: presentation.project, file: { $in: fileIds } }).select('file fileName fileType tables sheets images processingRevision updatedAt').lean(),
  ]);
  const fileById = new Map(files.map((file) => [String(file._id), file]));

  const budget = { remaining: includeImages ? MAX_IMAGES_PER_DECK : 0, bytes: 24 * 1024 * 1024 };
  const ordered = [];

  for (const fileId of fileIds) {
    const document = documents.find((entry) => String(entry.file) === fileId);
    if (!document) continue;
    const file = fileById.get(fileId);
    const imageBytes = await resolveImageBytes(file, document, budget);
    ordered.push({
      file: fileId,
      fileName: document.fileName,
      fileType: document.fileType,
      tables: document.tables || [],
      sheets: document.sheets || [],
      images: document.images || [],
      imageBytes,
      ...(includeRevision && { _id: document._id, processingRevision: document.processingRevision, updatedAt: document.updatedAt }),
    });
  }

  return ordered;
}

/**
 * Persist render errors on the presentation. Storage and commit errors
 * flow to the queue for a bounded retry.
 */
export async function runGeneration(presentation, claim, token) {
  const id = String(presentation._id);
  const job = presentation.exportJob;
  const filter = { ...claim, project: presentation.project, owner: presentation.owner,
    planVersion: versionFence(presentation.planVersion ?? 0), qualitySourceEpoch: presentation.qualitySourceEpoch ?? null };
  const superseded = () => Presentation.updateOne(claim, {
    $set: { status: 'failed', generationStatus: 'failed', generationError: 'The export inputs changed. Generate the current revision again.' },
    $unset: { work: 1, exportJob: 1 },
  });
  const current = async () => matchesExportIdentity(job, presentation, await readSnapshotSources(presentation))
    && Boolean(await Presentation.exists(filter));
  let result;
  let validation;
  const visualSourceFiles = [...new Set(pinnedPictures(presentation.plan).map(({ fileId }) => fileId))];
  try {
    if (!presentation.plan || !await Project.exists({ _id: presentation.project, user: presentation.owner })) {
      throw new Error('This presentation has no plan to render yet.');
    }
    if (!await current() || checkpointFingerprint(presentation, job.sourceRevisions) !== job.snapshotHash) {
      await superseded(); return;
    }
    const theme = resolveTheme(presentation.visualStyle);
    const allowedFiles = new Set(job.sourceRevisions.filter(({ documentId }) => documentId).map(({ fileId }) => fileId));
    const sourceDocuments = await loadSourceDocuments(presentation, { includeRevision: true,
      fileIds: (presentation.sourceFiles ?? []).map(String).filter((id) => allowedFiles.has(id)) });
    if (!sameSourceRevisions(job.sourceRevisions, sourceRevisionsFor(presentation.sourceFiles ?? [], sourceDocuments)) || !await current()) {
      await superseded(); return;
    }

    let visualExports;
    try { visualExports = await loadVisualExport(presentation); }
    catch (error) {
      if (error.statusCode === 422) throw new GenerationValidationError(error.message);
      throw error;
    }
    if (visualExports.length && !await current()) { await superseded(); return; }
    ({ result, validation } = await renderInWorker({
      presentationPlan: presentation.plan,
      sourceDocuments,
      visualExports,
      theme,
    }));

    if (!validation.ok) {
      throw new GenerationValidationError(
        `The generated file did not pass validation: ${validation.errors[0]}`,
      );
    }

  } catch (error) {
    await Presentation.updateOne(claim, {
      $set: { status: 'failed', generationStatus: 'failed', generationError: generationErrorMessage(error) },
      $unset: { work: 1, exportJob: 1 },
    });
    logger.error('generation.failed', { presentationId: id, type: error.name });
    return;
  }

  if (!await current() || !await Project.exists({ _id: presentation.project, user: presentation.owner })) {
    await superseded(); return;
  }
  const storagePath = await storageService.writeGenerated(`${id}-${token}.pptx`, result.buffer);
  if (!await current() || !await Project.exists({ _id: presentation.project, user: presentation.owner })) {
    await storageService.remove(storagePath);
    await superseded(); return;
  }
  const generatedAt = new Date();
  // If the database write outcome is ambiguous, retain the immutable object for reconciliation.
  const saved = await Presentation.updateOne(
    filter,
    {
      $set: {
        status: 'generated',
        generationStatus: 'generated',
        generationWarnings: result.warnings,
        generationError: null,
        generatedTheme: result.theme.id,
        rendererVersion: result.rendererVersion || RENDERER_VERSION,
        generatedAt,
        generatedFileSize: validation.info.size,
        generatedFilePath: storagePath,
        generatedPlanVersion: presentation.planVersion ?? 0,
         exportArtifact: { ...job, artifactId: token, generatedAt: generatedAt.toISOString(), sha256: artifactChecksum(result.buffer),
           ...(visualSourceFiles.length && { visualSourceFiles }) },
        generationMeta: {
          ...result.meta,
          validation: {
            slideCount: validation.info.slideCount,
            charts: validation.info.charts,
            media: validation.info.media,
            notesSlides: validation.info.notesSlides,
          },
        },
        processingError: null,
      },
      $unset: { work: 1, exportJob: 1 },
    },
  );
  if (!saved.matchedCount) {
    await storageService.remove(storagePath);
    await superseded();
    return;
  }

  if (presentation.generatedFilePath) await storageService.remove(presentation.generatedFilePath);
  logger.info('generation.completed', { presentationId: id, bytes: validation.info.size, slides: result.slideCount });
}

export const startGeneration = createWorkQueue({
  name: 'render',
  model: Presentation,
  identityField: 'exportJob.jobId',
  projection: '+exportJob +qualitySourceEpoch',
  pending: { status: 'generating' },
  started: { generationStatus: 'generating' },
  exhausted: { status: 'failed', generationStatus: 'failed', exportJob: null,
    generationError: 'Generation was interrupted. Generate the PowerPoint again to retry.' },
  run: runGeneration,
});

export default {
  startGeneration,
  loadSourceDocuments,
};
