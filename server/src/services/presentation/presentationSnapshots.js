import { createHash, randomUUID } from 'node:crypto';
import DocumentContent from '../../models/DocumentContent.js';
import Presentation from '../../models/Presentation.js';
import UploadedFile from '../../models/UploadedFile.js';
import ApiError from '../../utils/ApiError.js';
import { VERSION_LIMITS, versionSchema } from '../../validators/versionSchemas.js';
import { resolveTheme } from './pptx/pptxTheme.js';
import { sourceRevisionsFor } from './quality/qualityFreshness.js';

function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, ordered(value[key])]));
}

export const snapshotHash = (value) => createHash('sha256').update(JSON.stringify(ordered(value))).digest('hex');
export const sameSourceRevisions = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const versionCutoff = (now = Date.now()) => new Date(now - VERSION_LIMITS.ageDays * 86_400_000).toISOString();
export const versionFence = (version) => version === 0 ? { $in: [null, 0] } : version;

export async function readSnapshotSources(row) {
  const ids = row.sourceFiles ?? [];
  const [files, documents] = await Promise.all([
    UploadedFile.find({ project: row.project, _id: { $in: ids } }).select('processingStatus originalName extension').lean(),
    DocumentContent.find({ project: row.project, file: { $in: ids } }).select('file processingRevision updatedAt').lean(),
  ]);
  const states = new Map(files.map(({ _id, processingStatus }) => [String(_id), processingStatus]));
  const revisions = sourceRevisionsFor(ids, documents.filter(({ file }) => states.get(String(file)) === 'processed'));
  return {
    files, revisions,
    states: revisions.map(({ fileId }) => states.get(fileId) ?? 'missing'),
    ready: revisions.every(({ fileId, documentId }) => documentId && states.get(fileId) === 'processed'),
    busy: files.some(({ processingStatus }) => ['processing', 'uploaded'].includes(processingStatus)),
  };
}

export function checkpointFingerprint(row, sourceRevisions) {
  return snapshotHash([row.plan, resolveTheme(row.visualStyle).id, (row.sourceFiles ?? []).map(String), sourceRevisions]);
}

export function buildCheckpoint(row, sourceRevisions, { reason, name = null, originatingVersionId = null, required = false }) {
  const entry = {
    id: randomUUID(), schemaVersion: 1, planVersion: row.planVersion ?? 0, fingerprint: checkpointFingerprint(row, sourceRevisions),
    reason, name, originatingVersionId, createdAt: new Date().toISOString(),
    theme: resolveTheme(row.visualStyle).id, plan: row.plan, sourceFiles: (row.sourceFiles ?? []).map(String), sourceRevisions,
  };
  if (versionSchema.safeParse(entry).success && Buffer.byteLength(JSON.stringify(entry)) <= VERSION_LIMITS.bytes) return entry;
  if (required) throw ApiError.unprocessable('This presentation cannot be checkpointed within the supported schema and size limit.');
  return null;
}

export function versionMetadata({ plan, sourceRevisions, sourceFiles, fingerprint: _fingerprint, ...fields }) {
  return { ...fields, title: plan.title, slideCount: plan.slides.length, sourceCount: sourceFiles.length };
}

/** Read only small metadata, never all snapshot plans into the API process. */
export async function checkpointIndex(row) {
  const result = await Presentation.collection.findOne({ _id: row._id, owner: row.owner, project: row.project }, { projection: {
    'versionHistory.id': 1, 'versionHistory.schemaVersion': 1, 'versionHistory.planVersion': 1,
    'versionHistory.createdAt': 1, 'versionHistory.reason': 1, 'versionHistory.theme': 1,
    'versionHistory.name': 1, 'versionHistory.fingerprint': 1, 'versionHistory.title': 1, 'versionHistory.slideCount': 1,
    'versionHistory.sourceCount': 1, 'versionHistory.originatingVersionId': 1,
  } });
  return (result?.versionHistory ?? []).filter(({ createdAt }) => createdAt > versionCutoff());
}

/** The previous title/plan and its checkpoint share the caller's atomic CAS. */
export async function checkpointWrite(row, checkpoint) {
  if (!checkpoint) return { fence: {}, update: {} };
  const versions = await checkpointIndex(row);
  const identity = { fingerprint: checkpoint.fingerprint,
    ...(checkpoint.reason === 'named' && { name: checkpoint.name }),
    ...(checkpoint.reason === 'before-restore' && { planVersion: checkpoint.planVersion }) };
  const existing = versions.find((entry) => Object.entries(identity).every(([key, value]) => entry[key] === value));
  if (existing) {
    return { existing, fence: { versionHistory: { $elemMatch: { id: existing.id, createdAt: { $gt: versionCutoff() } } } }, update: {} };
  }
  const { title, slideCount, sourceCount } = versionMetadata(checkpoint);
  return {
    fence: { versionHistory: { $not: { $elemMatch: { ...identity, createdAt: { $gt: versionCutoff() } } } } },
    update: { $push: { versionHistory: { $each: [{ ...checkpoint, title, slideCount, sourceCount }], $slice: -VERSION_LIMITS.count } } },
  };
}

export async function loadCheckpoint(row, id) {
  const fields = { id, createdAt: { $gt: versionCutoff() } };
  const result = await Presentation.collection.findOne({ _id: row._id, owner: row.owner, project: row.project }, {
    projection: { versionHistory: { $elemMatch: fields } },
  });
  const stored = result?.versionHistory?.[0];
  if (!stored) throw ApiError.notFound('Version not found or no longer retained.');
  const { title: _title, slideCount: _count, sourceCount: _sources, ...entry } = stored;
  if (!versionSchema.safeParse(entry).success
    || entry.fingerprint !== checkpointFingerprint({ ...entry, visualStyle: entry.theme }, entry.sourceRevisions)) {
    throw ApiError.unprocessable('This historical snapshot is incompatible with the current editor.');
  }
  return entry;
}
