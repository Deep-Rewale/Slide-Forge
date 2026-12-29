/**
 * File service — the domain layer for uploads.
 *
 * Owns the full lifecycle:
 *   validate project → promote staged bytes into storage → create records →
 *   process in the background → expose status / content / delete / retry.
 *
 * Controllers stay thin: everything here is transport-independent, and the
 * staged files handed over by the upload middleware are always cleaned up
 * (on success they are moved, on any failure they are deleted), so nothing
 * is ever left behind in the storage tree.
 */
import fsp from 'node:fs/promises';
import mongoose from 'mongoose';
import Project from '../models/Project.js';
import UploadedFile from '../models/UploadedFile.js';
import DocumentContent from '../models/DocumentContent.js';
import Presentation from '../models/Presentation.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { LIMITS } from '../config/constants.js';
import storageService from './storageService.js';
import documentParserService from './documentParserService.js';
import { createWorkQueue, newWork } from './durableWork.js';
import { deleteVisualCatalog, publishVisualCatalog } from './visualAssets/catalogService.js';

function discardStaged(records) {
  return Promise.all(
    (records || []).map((record) =>
      fsp.rm(record.stagedPath, { force: true }).catch(() => {}),
    ),
  );
}

function fenceSourceChange(file) {
  return Presentation.updateMany({ project: file.project, sourceFiles: file._id },
    { $inc: { qualitySourceEpoch: 1 } }, { timestamps: false });
}

/** Delete a stored file plus its database record. */
async function destroyFile(file) {
  const deleted = await UploadedFile.deleteOne({ _id: file._id, processingStatus: { $ne: 'processing' } });
  if (!deleted.deletedCount) throw ApiError.conflict('This file is being processed. Try again when it finishes.');
  // A fix now sees a missing file or loses its CAS before the extraction changes.
  await fenceSourceChange(file);
  await DocumentContent.deleteOne({ file: file._id });
  await deleteVisualCatalog(file);
  await storageService.remove(file.storagePath);
  // Stage G objects may contain a literal copy of the deleted source image.
  // Revoke the saved artifact and remove its bytes, even after subsequent plan edits.
  const affected = { project: file.project, 'exportArtifact.visualSourceFiles': String(file._id), generatedFilePath: { $type: 'string' } };
  for await (const row of Presentation.find(affected).select('generatedFilePath').lean().cursor()) {
    const cleared = await Presentation.updateOne({ ...affected, _id: row._id, generatedFilePath: row.generatedFilePath },
      { $set: { generatedFilePath: null } }, { timestamps: false });
    if (cleared.modifiedCount) await storageService.remove(row.generatedFilePath);
  }
}

/** A project that exists and belongs to the user — 404 otherwise. */
async function requireOwnedProject(userId, projectId) {
  if (!mongoose.isValidObjectId(projectId)) throw ApiError.notFound('Project not found.');
  const project = await Project.findOne({ _id: projectId, user: userId }).lean();
  if (!project) throw ApiError.notFound('Project not found.');
  return project;
}

/** A file that exists inside one of the user's projects — 404 otherwise. */
async function requireOwnedFile(userId, fileId) {
  if (!mongoose.isValidObjectId(fileId)) throw ApiError.notFound('File not found.');
  const file = await UploadedFile.findOne({ _id: fileId }).lean();
  if (!file) throw ApiError.notFound('File not found.');
  const project = await Project.findOne({ _id: file.project, user: userId }).lean();
  if (!project) throw ApiError.notFound('File not found.');
  return file;
}

/** Compact per-file summary kept on the record for list views. */
function summarize(document) {
  const summary = { stats: document.stats };
  let keys = 0;

  for (const [key, value] of Object.entries(document.metadata || {})) {
    if (keys >= 12) break;
    if (typeof value === 'string') {
      if (!value) continue;
      summary[key] = value.slice(0, 200);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      summary[key] = value;
    } else {
      continue; // arrays/objects stay on the DocumentContent record
    }
    keys += 1;
  }

  return summary;
}

/**
 * A user-safe view of a file record.
 * Never includes `storagePath`/`storedName` — no filesystem paths to clients.
 */
export function toPublicFile(file) {
  return {
    id: String(file._id),
    originalName: file.originalName,
    extension: file.extension,
    size: file.size,
    mimeType: file.mimeType,
    processingStatus: file.processingStatus,
    processingError: file.processingError ?? null,
    parserType: file.parserType ?? null,
    documentId: file.documentId ? String(file.documentId) : null,
    metadata: file.metadata || {},
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
  };
}

/** Message shown to the user when processing fails (never a stack/path). */
function processingErrorMessage(error) {
  if (error instanceof ApiError) return error.message;
  return 'The file could not be processed. It may be corrupted or use an unsupported variant.';
}

/**
 * Run the parser pipeline for one file and record the outcome.
 * Never throws: every failure is captured on the record as `failed`.
 */
async function processFile(file, filter) {
  let result;
  try {
    if (!await Project.exists({ _id: file.project })) {
      throw ApiError.notFound('The source project no longer exists.');
    }
    result = await documentParserService.extractDocument(file);
  } catch (error) {
    if (!(error instanceof ApiError) || error.statusCode >= 500) throw error;
    await UploadedFile.updateOne(
      filter,
      { $set: { processingStatus: 'failed', processingError: processingErrorMessage(error) }, $unset: { work: 1 } },
    );
    logger.warn('file.processing_failed', { fileId: String(file._id), type: error.name });
    return;
  }
  if (!await UploadedFile.exists(filter)) return;
  await publishVisualCatalog(file, result);
  if (!await UploadedFile.exists(filter)) return;
  // The file is marked processing before this revision changes.
  await fenceSourceChange(file);
  const document = await DocumentContent.findOneAndUpdate(
    {
      file: file._id,
      $or: [{ processingRevision: { $lte: file.processingRevision } }, { processingRevision: { $exists: false } }],
    },
    { $set: { ...result.document, processingRevision: file.processingRevision } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  await UploadedFile.updateOne(filter, {
    $set: {
      processingStatus: 'processed',
      processingError: null,
      parserType: result.parserType,
      documentId: document._id,
      metadata: summarize(document),
    },
    $unset: { work: 1 },
  });
}

const startProcessing = createWorkQueue({
  name: 'parse',
  model: UploadedFile,
  pending: { processingStatus: { $in: ['uploaded', 'processing'] } },
  started: { processingStatus: 'processing' },
  increments: { processingRevision: 1 },
  exhausted: { processingStatus: 'failed', processingError: 'Processing was interrupted. Retry the file to extract it again.' },
  run: processFile,
});

/**
 * Persist validated upload records: move bytes into storage, create rows,
 * then process them in the background.
 */
export async function uploadFiles(userId, projectId, records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw ApiError.badRequest('No files were included in the upload.');
  }

  const created = [];

  try {
    const project = await requireOwnedProject(userId, projectId);

    const existing = await UploadedFile.countDocuments({ project: project._id });
    if (existing + records.length > LIMITS.maxFilesPerProject) {
      throw ApiError.conflict(
        `This project already holds ${existing} files (limit ${LIMITS.maxFilesPerProject}). ` +
          'Delete some files before uploading more.',
      );
    }

    for (const record of records) {
      const storagePath = await storageService.put(record.stagedPath, record.storedName);
      const file = await UploadedFile.create({
        project: project._id,
        originalName: record.originalName,
        storedName: record.storedName,
        mimeType: record.mimeType,
        extension: record.extension,
        size: record.size,
        storagePath,
        checksum: record.checksum,
        processingStatus: 'uploaded',
        work: newWork(),
      });
      created.push(file.toObject());
    }

    logger.info('upload.stored', { projectId, files: created.length });
  } catch (error) {
    // Undo anything that already landed, then drop the staged bytes.
    for (const file of created) {
      await destroyFile(file).catch((error) => logger.warn('upload.rollback_failed', error));
    }
    await discardStaged(records);
    throw error;
  }

  startProcessing();

  return created;
}

/** Files in a project owned by the user, most recent first. */
export async function listFiles(userId, projectId) {
  await requireOwnedProject(userId, projectId);
  return UploadedFile.find({ project: projectId }).sort({ createdAt: -1 }).lean();
}

/** One file record, scoped to its owner. */
export async function getFile(userId, fileId) {
  return requireOwnedFile(userId, fileId);
}

/** Status endpoint payload — small and cheap to poll. */
export async function getFileStatus(userId, fileId) {
  const file = await requireOwnedFile(userId, fileId);
  return {
    id: String(file._id),
    processingStatus: file.processingStatus,
    processingError: file.processingError ?? null,
    parserType: file.parserType ?? null,
    documentId: file.documentId ? String(file.documentId) : null,
    updatedAt: file.updatedAt,
  };
}

/** The normalized document for a file, plus the file record itself. */
export async function getFileContent(userId, fileId) {
  const file = await requireOwnedFile(userId, fileId);
  const document = await DocumentContent.findOne({ file: file._id }).lean();
  if (!document) {
    throw ApiError.notFound('No extracted content is available for this file yet.');
  }
  return { file, document };
}

/** Delete a file: stored bytes, extracted content and the record. */
export async function deleteFile(userId, fileId) {
  const file = await requireOwnedFile(userId, fileId);
  await destroyFile(file);
  logger.info('file.deleted', { fileId });
  return { id: String(file._id) };
}

/** Reset a failed (or stale) file and run the pipeline again. */
export async function reprocessFile(userId, fileId) {
  const file = await requireOwnedFile(userId, fileId);

  if (file.work || file.processingStatus === 'processing') {
    throw ApiError.conflict('This file is already being processed.');
  }

  const updated = await UploadedFile.findOneAndUpdate(
    { _id: file._id, updatedAt: file.updatedAt, work: { $exists: false } },
    {
      $set: {
        processingStatus: 'uploaded',
        processingError: null,
        parserType: null,
        documentId: null,
        metadata: {},
        work: newWork(),
      },
    },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) throw ApiError.conflict('The file changed. Please try again.');
  await fenceSourceChange(file);
  startProcessing();

  return updated;
}

/**
 * Mark files that were mid-processing when the process stopped.
 * Without this, a restart would leave rows stuck in `processing` forever.
 */
export async function recoverStaleProcessing() {
  const result = await UploadedFile.updateMany(
    { processingStatus: { $in: ['uploaded', 'processing'] }, work: { $exists: false } },
    {
      $set: {
        processingStatus: 'failed',
        processingError: 'Processing was interrupted. Retry the file to extract it again.',
      },
    },
  );

  if (result.modifiedCount > 0) {
    logger.warn(`Recovered ${result.modifiedCount} file(s) left in "processing" by a restart.`);
  }
  return result.modifiedCount;
}

export default {
  uploadFiles,
  listFiles,
  getFile,
  getFileStatus,
  getFileContent,
  deleteFile,
  reprocessFile,
  recoverStaleProcessing,
  toPublicFile,
};
