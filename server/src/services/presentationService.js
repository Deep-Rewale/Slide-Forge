import mongoose from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import UploadedFile from '../models/UploadedFile.js';
import DocumentContent from '../models/DocumentContent.js';
import Presentation from '../models/Presentation.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { PLANNING_LIMITS } from '../config/constants.js';
import env from '../config/env.js';
import storageService from './storageService.js';
import * as projectService from './projectService.js';
import { buildPlanningDigest } from './ai/documentDigest.js';
import { resolvePlanCitations, collectPlanReferences } from './ai/citations.js';
import aiService from './ai/aiService.js';
import { resolveAiConfig, getAiStatus } from './ai/aiProvider.js';
import { DOCUMENT_ANALYSIS_PROMPT_VERSION } from './ai/prompts/documentAnalysisPrompt.js';
import { PRESENTATION_PLANNING_PROMPT_VERSION } from './ai/prompts/presentationPlanningPrompt.js';
import { DOCUMENT_ANALYSIS_SCHEMA_VERSION } from './ai/schemas/documentAnalysisSchema.js';
import { PRESENTATION_PLAN_SCHEMA_VERSION } from './ai/schemas/presentationPlanSchema.js';
import { safeFileSlug } from './presentation/pptx/pptxHelpers.js';
import { renderPlanSchema } from './presentation/pptx/pptxRenderer.js';
import { startGeneration } from './presentation/renderPresentationService.js';
import { createWorkQueue, newWork } from './durableWork.js';
import { currentVersion, exportVersion, isStaleExport, prepareEditedPlan, getSlideAssets, suggestSlide } from './presentation/workspaceService.js';
import { EDITOR_LIMITS } from '../validators/planEditingSchemas.js';
import { buildCheckpoint, checkpointWrite, readSnapshotSources, sameSourceRevisions, versionFence } from './presentation/presentationSnapshots.js';
import { artifactChecksum, createExportIdentity, matchesExportIdentity, publicExportArtifact } from './presentation/exportIdentity.js';
import { checkDesignWrite } from './presentation/design/designWrites.js';
import { getVisualAsset, listVisualAssets, pinnedVisualDescriptors, validatePictureChanges } from './visualAssets/catalogService.js';
import { pinnedPictures } from './presentation/design/ownedPictures.js';
import { usesVersionedDesign } from './presentation/design/designPins.js';
import { sourceRevisionsFor } from './presentation/quality/qualityFreshness.js';
import { designNewPlan } from './presentation/designIntelligence/designRecommendationService.js';
import { designWritesEnabled } from './presentation/designIntelligence/contract.js';
import { qualityIdentityFor, queuedQualityFields, startQualityAnalysis } from './presentation/quality/qualityService.js';

/**
 * Presentation service — the Phase 3 domain layer.
 *
 * Lifecycle of a plan:
 *   POST /projects/:id/presentation-plan
 *     → validate brief + files (owned, processed, non-empty, within caps)
 *     → check AI configuration (503 before any record exists)
 *     → build the bounded digest (422 before any record exists)
 *     → create the record as `analyzing` and run the AI in the background
 *     → `analyzing` → `planned` (plan passed schema + citation checks)
 *                  ↘ `failed`  (processingError set, plan stays null)
 *
 * Controllers stay thin; nothing here is transport-dependent. Ownership
 * always answers 404, never 403.
 */

/** A presentation that exists and belongs to the user — 404 otherwise. */
export async function requireOwnedPresentation(userId, presentationId, projection) {
  if (!mongoose.isValidObjectId(presentationId)) {
    throw ApiError.notFound('Presentation not found.');
  }
  const presentation = await Presentation.findOne({ _id: presentationId, owner: userId }, projection).lean();
  if (!presentation) throw ApiError.notFound('Presentation not found.');
  // Scoped through the owning project (same pattern as files).
  await projectService.getProject(userId, String(presentation.project));
  return presentation;
}

/** Does this document contain anything the AI could actually read? */
function hasExtractableContent(document) {
  if ((document.stats?.textBlockCount || 0) > 0) return true;
  if ((document.tables || []).length > 0) return true;
  if ((document.sheets || []).length > 0) return true;
  if ((document.images || []).some((image) => image.ocr?.text)) return true;
  return false;
}

function unprocessedMessage(files) {
  const names = files.map((file) => `"${file.originalName}"`).join(', ');
  return `${names} must be processed successfully before it can be used for planning.`;
}

/**
 * Load and validate the source files for a planning request.
 * @returns {{ files: object[], documents: object[] }} ordered to match ids
 */
async function loadSourceMaterials(projectId, fileIds) {
  const ids = [...new Set(fileIds)];

  if (ids.length > PLANNING_LIMITS.maxFilesPerPlan) {
    throw ApiError.unprocessable(
      `A plan can use at most ${PLANNING_LIMITS.maxFilesPerPlan} source files.`,
    );
  }

  const files = await UploadedFile.find({ _id: { $in: ids }, project: projectId });
  if (files.length !== ids.length) {
    throw ApiError.notFound('One or more source files were not found in this project.');
  }

  const notProcessed = files.filter((file) => file.processingStatus !== 'processed');
  if (notProcessed.length > 0) {
    throw ApiError.unprocessable(unprocessedMessage(notProcessed));
  }

  const documents = await DocumentContent.find({ file: { $in: ids } });
  if (documents.length !== ids.length) {
    throw ApiError.unprocessable('Some source files have no extracted content yet.');
  }

  const empty = documents.filter((document) => !hasExtractableContent(document));
  if (empty.length > 0) {
    const names = empty.map((document) => `"${document.fileName}"`).join(', ');
    throw ApiError.unprocessable(`${names} contains no extractable content.`);
  }

  // Deterministic order: the order the caller selected the files in.
  documents.sort(
    (a, b) => ids.indexOf(String(a.file)) - ids.indexOf(String(b.file)),
  );

  return { files, documents, ids };
}

/** User-safe failure message — never a stack, path or provider payload. */
function planningErrorMessage(error) {
  if (error instanceof ApiError) return error.message;
  return 'The presentation could not be planned. Please try again.';
}

/**
 * Coarse generation state for `GET /api/presentations/:id/status`:
 * queued | generating | generated | failed.
 */
function generationState(presentation) {
  if (presentation.status === 'generating') {
    return presentation.generationStatus === 'generating' ? 'generating' : 'queued';
  }
  if (presentation.status === 'generated' && presentation.generationStatus === 'generated') {
    return 'generated';
  }
  if (presentation.generationStatus === 'failed' || presentation.generationError) {
    return 'failed';
  }
  return 'queued';
}

/** A user-safe view of a presentation record (no filesystem paths, no keys). */
export function toPublicPresentation(presentation, { files = [], includeAnalysis = true, sourceStale = false } = {}) {
  const byId = new Map(files.map((file) => [String(file._id), file]));
  const stale = isStaleExport(presentation) || sourceStale;

  return {
    id: String(presentation._id),
    project: String(presentation.project),
    title: presentation.title,
    status: presentation.status,
    objective: presentation.objective || '',
    audience: presentation.audience || '',
    requestedSlideCount: presentation.requestedSlideCount ?? null,
    slideCount: presentation.slideCount ?? 0,
    presentationType: presentation.presentationType,
    visualStyle: presentation.visualStyle,
    sourceFiles: (presentation.sourceFiles || []).map((id) => {
      const file = byId.get(String(id));
      return file
        ? {
            id: String(file._id),
            originalName: file.originalName,
            extension: file.extension,
            processingStatus: file.processingStatus,
          }
        : { id: String(id), originalName: 'Removed file', extension: '', processingStatus: 'failed' };
    }),
    plan: presentation.plan || null,
    planVersion: currentVersion(presentation),
    editorLimits: EDITOR_LIMITS,
    analysis: includeAnalysis ? presentation.analysis || null : null,
    aiMetadata: presentation.aiMetadata || null,
    ...(presentation.designResult && { designResult: presentation.designResult }),
    processingError: presentation.processingError || null,
    /**
     * Phase 4 generation state. Never includes `generatedFilePath` (a
     * storage-relative key) — downloads only ever go through the
     * authenticated download endpoint.
     */
    generation: {
      status: presentation.generationStatus || 'none',
      state: !presentation.plan ? 'none' : stale && presentation.status === 'generated' ? 'stale' : generationState(presentation),
      warnings: presentation.generationWarnings || [],
      error: presentation.generationError || null,
      theme: presentation.generatedTheme || null,
      rendererVersion: presentation.rendererVersion || null,
      generatedAt: presentation.generatedAt || null,
      fileSize: presentation.generatedFileSize ?? null,
      hasFile: presentation.status === 'generated' && Boolean(presentation.generatedFilePath) && !stale,
      planVersion: exportVersion(presentation),
      stale,
      artifact: publicExportArtifact(presentation.exportArtifact),
      jobId: presentation.exportJob?.jobId ?? null,
      queuedAt: presentation.exportJob?.queuedAt ?? null,
      meta: presentation.generationMeta || null,
    },
    createdAt: presentation.createdAt,
    updatedAt: presentation.updatedAt,
  };
}

async function filesFor(presentation) {
  if (!presentation.sourceFiles?.length) return [];
  return UploadedFile.find({ _id: { $in: presentation.sourceFiles } });
}

/** Persist the AI metadata recorded at request time (provenance only). */
function initialAiMetadata() {
  const status = getAiStatus();
  return { provider: status.provider, model: status.model };
}

/**
 * Run the full planning pipeline for one presentation.
 * Never throws: every failure is recorded on the record as `failed`.
 */
async function runPlanning(presentation, filter) {
  const presentationId = String(presentation._id);
  let result;
  let checkpoint;
  let designedResult;
  try {
    await projectService.getProject(String(presentation.owner), String(presentation.project));
    const { documents } = await loadSourceMaterials(presentation.project, presentation.sourceFiles.map(String));
    const { units, catalog } = buildPlanningDigest(documents);
    const brief = {
      title: presentation.title,
      objective: presentation.objective,
      audience: presentation.audience,
      slideCount: presentation.requestedSlideCount,
    };
    const aiMetadata = initialAiMetadata();
    const signal = AbortSignal.timeout(240_000);
    const { analysis, attempts: analysisAttempts, usage: analysisUsage } = await aiService.analyzeSourceUnits({
      units,
      brief,
      signal,
    });
    const { plan: rawPlan, attempts: planAttempts, usage: planUsage } = await aiService.createPlanFromAnalysis({
      analysis,
      brief,
      catalog,
      signal,
    });

    // Citation verification: untraceable references are dropped and marked
    // uncertain in the slide's speaker notes — a fabricated reference can
    // never survive into a stored plan.
    const { plan } = resolvePlanCitations(rawPlan, catalog);
    plan.slides.forEach((slide, index) => {
      slide.slideNumber = index + 1;
    });
    plan.estimatedSlideCount = plan.slides.length;

    result = {
      analysis, plan, slideCount: plan.slides.length,
      sourceReferences: collectPlanReferences(plan), status: 'planned', processingError: null,
      aiMetadata: {
        ...aiMetadata,
        prompts: { analysis: DOCUMENT_ANALYSIS_PROMPT_VERSION, planning: PRESENTATION_PLANNING_PROMPT_VERSION },
        schemas: { analysis: DOCUMENT_ANALYSIS_SCHEMA_VERSION, plan: PRESENTATION_PLAN_SCHEMA_VERSION },
        attempts: { analysis: analysisAttempts, plan: planAttempts },
        usage: { analysis: analysisUsage, plan: planUsage },
        completedAt: new Date().toISOString(),
      },
    };
    if (presentation.designRequest) {
      try {
        const design = await designNewPlan(presentation, documents, plan, signal);
        if (design) designedResult = { ...result, plan: design.plan, slideCount: design.plan.slides.length, designResult: design.summary,
          ...(design.changes.length && queuedQualityFields(qualityIdentityFor(presentation, documents))) };
      } catch {
        // Design selection never consumes or fails a successfully planned deck.
        logger.warn('planning.design_fallback', { presentationId });
      }
      if (!designedResult) result.designResult = { mode: 'standard', planVersion: currentVersion(presentation),
        diagnostics: ['The standard design was retained because a current eligible design proposal was unavailable.'] };
    }
    if (currentVersion(presentation) === 0 || !presentation.slideCount) {
      checkpoint = buildCheckpoint({ ...presentation, plan: designedResult?.plan ?? plan },
        sourceRevisionsFor(presentation.sourceFiles, documents), { reason: 'initial' });
    }
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    result = { status: 'failed', processingError: planningErrorMessage(error), plan: null };
    logger.error('planning.failed', { presentationId, code: error instanceof ApiError ? error.code : 'INTERNAL_ERROR' });
  }
  if (checkpoint) {
    const history = await checkpointWrite(presentation, checkpoint);
    const saved = await Presentation.updateOne({ ...filter, ...history.fence,
      qualitySourceEpoch: presentation.qualitySourceEpoch ?? null }, {
      $set: designedResult ?? result, $unset: { work: 1, designRequest: 1 }, ...history.update,
    });
    if (saved.matchedCount) {
      if (designedResult?.qualityWork) startQualityAnalysis();
      return;
    }
  }
  // A legacy/oversize plan or changing source must not lose a successful plan.
  await Presentation.updateOne(filter, { $set: result, $unset: { work: 1, designRequest: 1 } });
}

const startPlanning = createWorkQueue({
  name: 'plan',
  model: Presentation,
  pending: { status: 'analyzing' },
  started: {},
  projection: '+qualitySourceEpoch +designRequest',
  exhausted: { status: 'failed', processingError: 'Planning was interrupted. Regenerate the plan to try again.' },
  run: runPlanning,
});

/**
 * POST /api/projects/:projectId/presentation-plan
 * Validates everything up-front (so bad requests create no records), then
 * runs the AI in the background.
 */
export async function createPlan(userId, projectId, { fileIds, objective, audience, slideCount, title, design }) {
  const project = await projectService.getProject(userId, projectId);

  // Fail fast on configuration: 503 before a record exists.
  resolveAiConfig();
  if (design && design.mode !== 'standard' && !designWritesEnabled()) {
    throw ApiError.unprocessable('Experimental design edits are disabled on this server.');
  }

  const { files, documents, ids } = await loadSourceMaterials(project._id, fileIds);
  const digest = buildPlanningDigest(documents);

  const presentation = await Presentation.create({
    project: project._id,
    owner: userId,
    title: (title || project.name || 'Presentation').slice(0, 200),
    status: 'analyzing',
    work: newWork(),
    sourceFiles: ids,
    objective: objective || '',
    audience: audience || '',
    requestedSlideCount: slideCount ?? PLANNING_LIMITS.defaultSlides,
    ...(design?.standardTheme && { visualStyle: design.standardTheme }),
    ...(design && design.mode !== 'standard' && { designRequest: design }),
    aiMetadata: initialAiMetadata(),
    plan: null,
    analysis: null,
    processingError: null,
  });

  startPlanning();

  logger.info(
    `Planning started for presentation ${presentation._id} ` +
      `(${files.length} file(s), ${digest.units.length} analysis pass(es)).`,
  );

  // Snapshot the record as created (status "analyzing") — the response must
  // not race the background run that may already be finishing.
  return toPublicPresentation(presentation.toObject(), { files, includeAnalysis: false });
}

/** GET /api/presentations/:presentationId */
export async function getPresentation(userId, presentationId) {
  const presentation = await requireOwnedPresentation(userId, presentationId, '+exportArtifact +exportJob +qualitySourceEpoch');
  const files = await filesFor(presentation);
  return toPublicPresentation(presentation, { files, includeAnalysis: true, sourceStale: await hasStaleExportInputs(presentation) });
}

/**
 * Presentations of a project, newest first — for the project page.
 * Analysis is omitted here (outline only); the single GET returns it.
 */
export async function listPresentationsForProject(userId, projectId) {
  await projectService.getProject(userId, projectId);
  const presentations = await Presentation.find({ project: projectId, owner: userId })
    .select('-analysis -work +exportArtifact +qualitySourceEpoch')
    .sort({ updatedAt: -1 })
    .lean();
  const ids = presentations.flatMap((presentation) => presentation.sourceFiles || []);
  const files = ids.length ? await UploadedFile.find({ _id: { $in: ids } }) : [];
  return Promise.all(presentations.map(async (presentation) =>
    toPublicPresentation(presentation, { files, includeAnalysis: false, sourceStale: await hasStaleExportInputs(presentation) })));
}

/** POST /api/presentations/:presentationId/regenerate */
export async function regeneratePlan(userId, presentationId, patch = {}) {
  const existing = await requireOwnedPresentation(userId, presentationId, '+qualitySourceEpoch');

  if (existing.status === 'analyzing') {
    throw ApiError.conflict('This presentation is already being planned.');
  }
  if (existing.status === 'generating') {
    throw ApiError.conflict('This presentation is currently being rendered. Try again later.');
  }
  if (currentVersion(existing) >= Number.MAX_SAFE_INTEGER) throw ApiError.conflict('This presentation has reached its revision limit.');

  resolveAiConfig();

  const { ids, documents } = await loadSourceMaterials(
    String(existing.project),
    (existing.sourceFiles || []).map(String),
  );
  buildPlanningDigest(documents);

  const brief = {
    title: existing.title,
    objective: patch.objective ?? existing.objective ?? '',
    audience: patch.audience ?? existing.audience ?? '',
    slideCount: patch.slideCount ?? existing.requestedSlideCount ?? PLANNING_LIMITS.defaultSlides,
  };
  const sources = existing.plan ? await readSnapshotSources(existing) : null;
  const checkpoint = sources?.ready ? buildCheckpoint(existing, sources.revisions, { reason: 'before-regeneration' }) : null;
  const history = await checkpointWrite(existing, checkpoint);

  const updated = await Presentation.findOneAndUpdate(
    { _id: existing._id, status: existing.status, updatedAt: existing.updatedAt, planVersion: versionFence(currentVersion(existing)),
      qualitySourceEpoch: existing.qualitySourceEpoch ?? null, ...history.fence },
    {
      $set: {
        status: 'analyzing',
        work: newWork(),
        plan: null,
        analysis: null,
        processingError: null,
        sourceFiles: ids,
        objective: brief.objective,
        audience: brief.audience,
        requestedSlideCount: brief.slideCount,
        aiMetadata: initialAiMetadata(),
        // The old PPTX described the old plan — it must not survive a
        // re-plan (and the file itself is removed right after).
        generationStatus: 'none',
        generationWarnings: [],
        generationError: null,
        generatedTheme: null,
        rendererVersion: null,
        generatedAt: null,
        generatedFileSize: null,
        generatedFilePath: null,
        generationMeta: null,
        generatedPlanVersion: null,
      },
      $inc: { planVersion: 1 },
      $unset: { exportArtifact: 1, exportJob: 1, designResult: 1, designRequest: 1 },
      ...history.update,
    },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw ApiError.conflict('The presentation changed. Please try again.');

  // Best-effort: a stale file never blocks a re-plan.
  if (existing.generatedFilePath) {
    await storageService.remove(existing.generatedFilePath);
  }

  startPlanning();

  const files = await filesFor(updated);
  return toPublicPresentation(updated, { files, includeAnalysis: false });
}

/**
 * POST /api/presentations/:presentationId/generate → 202
 *
 * Starts a background PPTX render. Requires a valid plan; the response is
 * a snapshot with `status: generating` so the client can poll `/status`.
 * Re-issuing while a render is running answers 409.
 */
export async function generatePresentation(userId, presentationId, { planVersion } = {}) {
  const existing = await requireOwnedPresentation(userId, presentationId, '+exportArtifact +qualitySourceEpoch');
  if (planVersion !== undefined && planVersion !== currentVersion(existing)) {
    throw ApiError.conflict('This presentation has changed. Reload before exporting it.');
  }

  if (!existing.plan) {
    throw ApiError.unprocessable('This presentation has no plan to render yet. Create the plan first.');
  }
  if (existing.status === 'analyzing') {
    throw ApiError.conflict('This presentation is still being planned. Try again once the plan is ready.');
  }
  if (existing.status === 'generating') {
    throw ApiError.conflict('This presentation is already being generated.');
  }
  if (!renderPlanSchema.safeParse(existing.plan).success) {
    if (usesVersionedDesign(existing.plan)) throw ApiError.unprocessable('This presentation has an incompatible design pin or plan. Its saved content was kept.');
    throw ApiError.unprocessable('This presentation has an invalid plan. Regenerate the plan first.');
  }
  const sources = await readSnapshotSources(existing);
  if (sources.busy) throw ApiError.conflict('Sources are still processing. Export when they are ready.');
  if (existing.status === 'generated' && !isStaleExport(existing) && !await hasStaleExportInputs(existing, sources)) {
    throw ApiError.conflict('Remove the generated PowerPoint before rebuilding it.');
  }
  const exportJob = await createExportIdentity(existing, sources);

  const updated = await Presentation.findOneAndUpdate(
    { _id: existing._id, owner: existing.owner, project: existing.project, status: existing.status, updatedAt: existing.updatedAt,
      planVersion: versionFence(currentVersion(existing)), qualitySourceEpoch: existing.qualitySourceEpoch ?? null },
    {
      $set: {
        status: 'generating',
        generationStatus: 'queued',
        work: newWork(),
        generationError: null,
        generationWarnings: [],
        exportJob: { ...exportJob, queuedAt: new Date() },
      },
    },
    { returnDocument: 'after' },
  ).select('+exportJob').lean();
  if (!updated) throw ApiError.conflict('This presentation is already being generated.');

  startGeneration();

  logger.info(`PPTX generation started for presentation ${updated._id}.`);
  return toPublicPresentation(updated, { files: await filesFor(updated), includeAnalysis: false });
}

async function hasStaleExportInputs(row, sources) {
  if (!row.generatedFilePath || isStaleExport(row)) return false;
  // Older artifacts have no recorded extraction/renderer identity. Keep the
  // bytes but require a verified rebuild before advertising a current file.
  return !row.exportArtifact || !matchesExportIdentity(row.exportArtifact, row, sources ?? await readSnapshotSources(row));
}

/** GET /api/presentations/:presentationId/status — cheap poll payload. */
export async function getGenerationStatus(userId, presentationId) {
  const presentation = await requireOwnedPresentation(userId, presentationId,
    'project owner visualStyle sourceFiles status plan.title plan.slides.design generationStatus generationWarnings generationError generatedFileSize generatedAt generatedFilePath generatedTheme rendererVersion planVersion generatedPlanVersion generationMeta.validation.slideCount slideCount +exportArtifact +exportJob +qualitySourceEpoch',
  );

  if (!presentation.plan) {
    throw ApiError.unprocessable('This presentation has no plan to render yet. Create the plan first.');
  }

  const stale = isStaleExport(presentation) || await hasStaleExportInputs(presentation);
  return {
    state: stale && presentation.status === 'generated' ? 'stale' : generationState(presentation),
    status: presentation.status,
    slideCount: presentation.generationMeta?.validation?.slideCount ?? presentation.slideCount ?? 0,
    theme: presentation.generatedTheme || null,
    rendererVersion: presentation.rendererVersion || null,
    warnings: presentation.generationWarnings || [],
    error: presentation.generationError || null,
    fileSize: presentation.generatedFileSize ?? null,
    generatedAt: presentation.generatedAt || null,
    hasFile: presentation.status === 'generated' && Boolean(presentation.generatedFilePath) && !stale,
    planVersion: currentVersion(presentation),
    generatedPlanVersion: exportVersion(presentation),
    stale,
    artifact: publicExportArtifact(presentation.exportArtifact),
    jobId: presentation.exportJob?.jobId ?? null,
    queuedAt: presentation.exportJob?.queuedAt ?? null,
  };
}

/**
 * GET /api/presentations/:presentationId/download — streams the generated
 * PPTX to its owner. Returns bytes + a safe attachment file name; the
 * controller owns the headers.
 */
export async function downloadGeneratedFile(userId, presentationId, planVersion, jobId) {
  const presentation = await requireOwnedPresentation(userId, presentationId, '+exportArtifact +qualitySourceEpoch');
  const outdated = () => ApiError.conflict('The PowerPoint export is outdated. Export the current presentation first.');
  if (isStaleExport(presentation) || await hasStaleExportInputs(presentation)
    || (planVersion !== undefined && planVersion !== currentVersion(presentation))
    || (jobId !== undefined && jobId !== presentation.exportArtifact?.jobId)) {
    throw outdated();
  }

  if (presentation.status !== 'generated' || !presentation.generatedFilePath) {
    throw ApiError.notFound('No generated PowerPoint file exists for this presentation yet.');
  }
  // Defense in depth: only ever stream keys from the generated/ area.
  const expectedKey = new RegExp(`^generated/${presentation._id}(?:-[a-f0-9-]{36})?\\.pptx$`);
  if (!expectedKey.test(presentation.generatedFilePath)) {
    throw ApiError.notFound('The generated file is not available.');
  }

  const artifactFilter = {
    _id: presentation._id, owner: presentation.owner, project: presentation.project, status: 'generated',
    planVersion: versionFence(currentVersion(presentation)), qualitySourceEpoch: presentation.qualitySourceEpoch ?? null,
    generatedFilePath: presentation.generatedFilePath, 'exportArtifact.jobId': presentation.exportArtifact.jobId,
  };
  const markUnavailable = (message) => Presentation.updateOne(artifactFilter, {
    $set: { status: 'failed', generationStatus: 'failed', generationError: message },
  });
  let buffer;
  try {
    buffer = await storageService.read(presentation.generatedFilePath, env.generation.maxGenerationFileSize);
  } catch (error) {
    if (error.code === 'ENOENT' || error.name === 'NoSuchKey') {
      const message = 'The generated file is no longer available. Generate it again.';
      await markUnavailable(message);
      throw ApiError.notFound(message);
    }
    throw ApiError.serviceUnavailable('The generated file could not be retrieved. Try again shortly.');
  }
  if (artifactChecksum(buffer) !== presentation.exportArtifact.sha256) {
    const message = 'The PowerPoint file did not match its integrity checksum. Generate it again.';
    await markUnavailable(message);
    throw ApiError.serviceUnavailable(message);
  }
  await projectService.getProject(userId, String(presentation.project));
  if (await hasStaleExportInputs(presentation) || !await Presentation.exists(artifactFilter)) throw outdated();

  const title = presentation.plan?.title || presentation.title || 'presentation';
  return { buffer, fileName: `${safeFileSlug(title)}.pptx`, size: buffer.length };
}

/** DELETE /api/presentations/:presentationId/generated-file */
export async function deleteGeneratedFile(userId, presentationId) {
  const presentation = await requireOwnedPresentation(userId, presentationId);

  if (!presentation.generatedFilePath) {
    throw ApiError.notFound('No generated PowerPoint file exists for this presentation.');
  }
  if (presentation.status === 'generating') {
    throw ApiError.conflict('The file is being generated right now. Try again in a moment.');
  }

  const updated = await Presentation.findOneAndUpdate(
    { _id: presentation._id, status: presentation.status, generatedFilePath: presentation.generatedFilePath },
    {
      $set: {
        status: presentation.plan ? 'planned' : presentation.status,
        generationStatus: 'none',
        generationWarnings: [],
        generationError: null,
        generatedTheme: null,
        rendererVersion: null,
        generatedAt: null,
        generatedFileSize: null,
        generatedFilePath: null,
        generationMeta: null,
        generatedPlanVersion: null,
      },
      $unset: { exportArtifact: 1, exportJob: 1 },
    },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw ApiError.notFound('Presentation not found.');
  await storageService.remove(presentation.generatedFilePath);

  logger.info(`Generated PPTX deleted for presentation ${presentationId}.`);
  return toPublicPresentation(updated, { files: await filesFor(updated), includeAnalysis: false });
}

/** PATCH /api/presentations/:presentationId — legacy brief or versioned editor changes. */
export async function updatePresentation(userId, presentationId, patch) {
  const existing = await requireOwnedPresentation(userId, presentationId, '+exportArtifact +qualitySourceEpoch');

  const set = {};
  if (patch.title !== undefined) set.title = patch.title;
  if (patch.objective !== undefined) set.objective = patch.objective;
  if (patch.audience !== undefined) set.audience = patch.audience;

  const editing = Boolean(patch.presentationPlan || patch.theme);
  const filter = { _id: presentationId };
  const changes = { $set: set };
  if (editing) {
    if (!existing.plan) throw ApiError.unprocessable('This presentation has no plan to edit.');
    if (patch.planVersion !== currentVersion(existing) || patch.planVersion === Number.MAX_SAFE_INTEGER || existing.status === 'analyzing') {
      throw ApiError.conflict('The presentation changed or is busy. Your edits were not saved.');
    }
    const plan = patch.presentationPlan ? await prepareEditedPlan(existing, patch.presentationPlan) : existing.plan;
    if (patch.presentationPlan) {
      const prior = new Map(existing.plan.slides.filter(({ design }) => design).map((slide) => [slide.design.slideId, slide]));
      const movedPictureText = plan.slides.some(({ design, textPlacement }) => design?.pictures && textPlacement
        && !isDeepStrictEqual(prior.get(design.slideId)?.textPlacement, textPlacement));
      const visualAssets = movedPictureText ? await pinnedVisualDescriptors({ ...existing, plan }) : undefined;
      checkDesignWrite(existing.plan, plan, visualAssets);
      await validatePictureChanges(existing, plan);
    }
    Object.assign(set, {
      plan,
      slideCount: plan.slides.length,
      sourceReferences: collectPlanReferences(plan),
      visualStyle: patch.theme ?? existing.visualStyle,
      status: 'planned',
      generationStatus: 'none',
      generationError: null,
      processingError: null,
    });
    if (patch.presentationPlan) set.title = plan.title;
    set.generatedPlanVersion = exportVersion(existing);
    Object.assign(filter, { status: existing.status, updatedAt: existing.updatedAt, planVersion: versionFence(patch.planVersion),
      qualitySourceEpoch: existing.qualitySourceEpoch ?? null });
    changes.$inc = { planVersion: 1 };
    if (existing.status === 'generating') changes.$unset = { exportJob: 1, work: 1 };
  }
  const updated = await Presentation.findOneAndUpdate(
    filter,
    changes,
    { returnDocument: 'after' },
  ).select('+exportArtifact +qualitySourceEpoch').lean();
  if (!updated && editing) throw ApiError.conflict('The presentation changed while saving. Your edits were not saved.');
  if (!updated) throw ApiError.notFound('Presentation not found.');

  const files = await filesFor(updated);
  return toPublicPresentation(updated, { files, includeAnalysis: false, sourceStale: await hasStaleExportInputs(updated) });
}

export async function workspaceSlideAssets(userId, presentationId, input) {
  const presentation = await requireOwnedPresentation(userId, presentationId);
  if (!presentation.plan) throw ApiError.unprocessable('This presentation has no plan to preview.');
  return getSlideAssets(presentation, input);
}

export async function workspacePictureCatalog(userId, presentationId) {
  const presentation = await requireOwnedPresentation(userId, presentationId);
  return { ...await listVisualAssets(presentation), writesEnabled: process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES === '1' };
}

export async function workspacePicture(userId, presentationId, ref, size) {
  return getVisualAsset(await requireOwnedPresentation(userId, presentationId), ref, size);
}

export async function regenerateSingleSlide(userId, presentationId, slideNumber, { instruction, planVersion }, signal) {
  const presentation = await requireOwnedPresentation(userId, presentationId, '+qualitySourceEpoch');
  if (currentVersion(presentation) !== planVersion || ['analyzing', 'generating'].includes(presentation.status)) {
    throw ApiError.conflict('Save the latest presentation before revising a slide.');
  }
  const current = presentation.plan?.slides?.[slideNumber - 1];
  if (!current) throw ApiError.notFound('Slide not found.');
  const sources = await readSnapshotSources(presentation);
  if (sources.busy) throw ApiError.conflict('Source files are still processing. Try again when they finish.');
  const slide = await suggestSlide(presentation, current, instruction, signal);
  const latest = await readSnapshotSources(presentation);
  const unchanged = !latest.busy && sameSourceRevisions(sources.revisions, latest.revisions)
    && sameSourceRevisions(sources.states, latest.states)
    && await Presentation.exists({
      _id: presentation._id, owner: presentation.owner, project: presentation.project, updatedAt: presentation.updatedAt,
      planVersion: versionFence(planVersion), qualitySourceEpoch: presentation.qualitySourceEpoch ?? null,
    });
  if (!unchanged) throw ApiError.conflict('The presentation or sources changed during the revision. Try again with the latest version.');
  if (!renderPlanSchema.safeParse({ ...presentation.plan, slides: [slide] }).success) {
    throw ApiError.unprocessable('The AI did not return a valid slide.');
  }
  return { slide, planVersion };
}

/** DELETE /api/presentations/:presentationId */
export async function deletePresentation(userId, presentationId) {
  await requireOwnedPresentation(userId, presentationId);
  const presentation = await Presentation.findOneAndDelete({ _id: presentationId, owner: userId }).lean();
  if (!presentation) throw ApiError.notFound('Presentation not found.');
  // Best-effort: the file dies with its record.
  if (presentation.generatedFilePath) {
    await storageService.remove(presentation.generatedFilePath);
  }
  logger.info(`Presentation deleted: ${presentationId}`);
  return { id: presentationId };
}

/**
 * Mark presentations that were mid-planning, mid-generation or mid-quality
 * analysis when the process stopped. Without this, a restart would leave rows
 * stuck in `analyzing`, `generating` or a quality job forever.
 */
export async function recoverStalePlanning() {
  const result = await Presentation.updateMany(
    { status: 'analyzing', work: { $exists: false } },
    {
      $set: {
        status: 'failed',
        processingError: 'Planning was interrupted. Regenerate the plan to try again.',
        plan: null,
      },
    },
  );

  // An interrupted render keeps its plan and prior artifact. An unreferenced
  // file from a crashed attempt is handled by storage reconciliation.
  const generation = await Presentation.updateMany(
    { status: 'generating', work: { $exists: false } },
    {
      $set: {
        status: 'failed',
        generationStatus: 'failed',
        generationError: 'Generation was interrupted. Generate the PowerPoint again to retry.',
      },
      $unset: { exportJob: 1 },
    },
  );

  // A quality row without a lease was interrupted between claim and commit.
  // Rows that still hold a lease are recovered by the queue after it expires.
  const reviews = await Promise.all([
    ['quality', 'Quality analysis was interrupted. Request analysis again to retry.'],
    ['critique', 'AI review was interrupted. Request another review to retry.'],
    ['refinement', 'AI refinement was interrupted. Request another proposal to retry.'],
  ].map(([kind, message]) => Presentation.updateMany(
    { [`${kind}Status`]: { $in: ['queued', 'processing'] }, [`${kind}Work`]: null },
    { $set: { [`${kind}Status`]: 'failed', [`${kind}Error`]: message } },
    { timestamps: false },
  )));

  if (result.modifiedCount > 0) {
    logger.warn(`Recovered ${result.modifiedCount} presentation(s) left in "analyzing" by a restart.`);
  }
  if (generation.modifiedCount > 0) {
    logger.warn(
      `Recovered ${generation.modifiedCount} presentation(s) left in "generating" by a restart.`,
    );
  }
  const recoveredReviews = reviews.reduce((total, result) => total + result.modifiedCount, 0);
  if (recoveredReviews > 0) {
    logger.warn(`Recovered ${recoveredReviews} presentation review job(s) without leases.`);
  }
  return result.modifiedCount + generation.modifiedCount + recoveredReviews;
}

export default {
  createPlan,
  getPresentation,
  listPresentationsForProject,
  regeneratePlan,
  updatePresentation,
  deletePresentation,
  generatePresentation,
  getGenerationStatus,
  downloadGeneratedFile,
  deleteGeneratedFile,
  recoverStalePlanning,
  toPublicPresentation,
};
