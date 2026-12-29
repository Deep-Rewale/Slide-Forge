import { createWorkQueue, newWork } from '../../durableWork.js';
import env from '../../../config/env.js';
import logger from '../../../utils/logger.js';
import DocumentContent from '../../../models/DocumentContent.js';
import Presentation from '../../../models/Presentation.js';
import Project from '../../../models/Project.js';
import UploadedFile from '../../../models/UploadedFile.js';
import ApiError from '../../../utils/ApiError.js';
import { presentationQualityReportSchema } from '../../../validators/qualitySchemas.js';
import { requireOwnedPresentation } from '../../presentationService.js';
import { analyzePresentationQuality, qualityAnalysisVersion } from './qualityEngine.js';
import { isQualityReportFresh, sameQualityIdentity, sourceRevisionsFor } from './qualityFreshness.js';
import { pinnedVisualDescriptors } from '../../visualAssets/catalogService.js';

const REVISION_FIELDS = '_id file processingRevision updatedAt';
const QUALITY_PROJECTION = '+qualityReport +qualitySourceEpoch';
const ACTIVE_STATES = ['queued', 'processing'];
const INTERRUPTED_MESSAGE = 'Quality analysis was interrupted. Request analysis again to retry.';
export const QUALITY_RENDER_LIMITS = {
  tableRows: env.generation.maxTableRowsPerSlide,
  tableColumns: env.generation.maxTableColumnsPerSlide,
};

export function readQualitySources(presentation, includeVisuals = false) {
  return DocumentContent.find({ project: presentation.project, file: { $in: presentation.sourceFiles ?? [] } })
    .select(includeVisuals ? `${REVISION_FIELDS} fileName sheets tables images.contentType` : REVISION_FIELDS).lean();
}

async function readQualityContext(presentation, includeVisuals = false) {
  const ids = presentation.sourceFiles ?? [];
  const [documents, files] = await Promise.all([
    readQualitySources(presentation, includeVisuals),
    ids.length ? UploadedFile.find({ project: presentation.project, _id: { $in: ids } }).select('processingStatus').lean() : [],
  ]);
  const states = new Map(files.map(({ _id, processingStatus }) => [String(_id), processingStatus]));
  const sourcesBusy = files.some(({ processingStatus }) => ['uploaded', 'processing'].includes(processingStatus));
  const sources = documents.filter(({ file }) => {
    const state = states.get(String(file));
    // Old extraction-only records remain readable until a tracked source mutation.
    return state === 'processed' || state === undefined && presentation.qualitySourceEpoch == null;
  });
  return { sources, sourcesBusy };
}

export function needsQualitySourceVisuals(plan) {
  return plan.slides.some(({ type, chartData, tableData }) =>
    type === 'image' || (type === 'chart' && !chartData) || (['table', 'appendix'].includes(type) && !tableData));
}

export function qualityIdentityFor(presentation, sources) {
  return {
    presentationId: String(presentation._id),
    presentationVersion: presentation.planVersion ?? 0,
    sourceRevisions: sourceRevisionsFor(presentation.sourceFiles ?? [], sources),
    analysisVersion: qualityAnalysisVersion(QUALITY_RENDER_LIMITS),
  };
}

export function planVersionFilter(version) {
  return version === 0 ? { $in: [0, null] } : version;
}

/**
 * Stage B report state for a loaded presentation.
 * @param {object[]} [sources] pre-loaded revision rows; fetched when omitted.
 * @returns {'not_analyzed'|'current'|'stale'} a stale report is never returned
 *   as actionable content — only as a state.
 */
export async function getQualityReportState(presentation, sources) {
  if (!presentation.qualityReport) return { status: 'not_analyzed', report: null };
  const parsed = presentationQualityReportSchema.safeParse(presentation.qualityReport);
  if (!parsed.success) return { status: 'stale', report: null };
  const context = sources ? { sources } : await readQualityContext(presentation);
  if (context.sourcesBusy) return { status: 'stale', report: null };
  const identity = qualityIdentityFor(presentation, context.sources);
  return isQualityReportFresh(parsed.data, identity)
    ? { status: 'current', report: parsed.data } : { status: 'stale', report: null };
}

/**
 * Saves one bounded report without changing edit timestamps, versions or PPTX state.
 *
 * @param {object} [options.job] `{ filter }` — the token and identity fence.
 *   Completion and lease release happen in the same update.
 */
export async function analyzeSavedPresentation(presentation, { now = new Date(), job = null } = {}) {
  if (!presentation.plan?.slides?.length) throw ApiError.unprocessable('This presentation has no saved plan to review.');
  const { sources, sourcesBusy } = await readQualityContext(presentation, needsQualitySourceVisuals(presentation.plan));
  if (sourcesBusy) throw ApiError.conflict('Source content changed or is still being processed. Request analysis again.');
  const identity = qualityIdentityFor(presentation, sources);
  if (job && !sameQualityIdentity(presentation.qualityJob?.identity, identity)) {
    throw ApiError.conflict('The presentation or source content changed before analysis. Request analysis again.');
  }
  const existing = presentationQualityReportSchema.safeParse(presentation.qualityReport);
  const reusable = existing.success && isQualityReportFresh(existing.data, identity);
  if (reusable && !job) return existing.data;

  const report = reusable ? existing.data : analyzePresentationQuality({
    ...identity, plan: presentation.plan, visualStyle: presentation.visualStyle,
    sourceFiles: presentation.sourceFiles, sourceDocuments: sources, renderLimits: QUALITY_RENDER_LIMITS, now,
    visualAssets: await pinnedVisualDescriptors(presentation),
  });
  // Re-check the identity after the (synchronous) analysis: a source that was
  // reprocessed while we read it invalidates the result before it is stored.
  const current = await readQualityContext(presentation);
  if (current.sourcesBusy || !isQualityReportFresh(report, qualityIdentityFor(presentation, current.sources))) {
    throw ApiError.conflict('The source content changed during analysis. Try again with the current revision.');
  }
  if (job && !await Project.exists({ _id: presentation.project, user: presentation.owner })) {
    throw ApiError.conflict('The project is no longer available.');
  }
  const filter = {
    ...(job?.filter ?? {}),
    _id: presentation._id, project: presentation.project, owner: presentation.owner,
    plan: { $ne: null },
    planVersion: planVersionFilter(identity.presentationVersion),
    qualitySourceEpoch: presentation.qualitySourceEpoch ?? null,
  };
  const update = {
    $set: { qualityReport: report, ...(job ? { qualityStatus: 'complete', qualityError: null } : {}) },
    ...(job ? { $unset: { qualityWork: 1 } } : {}),
  };
  const result = await Presentation.updateOne(filter, update, { timestamps: false });
  if (!result.matchedCount) throw ApiError.conflict('The presentation changed during analysis. Reload and try again.');
  return report;
}

/**
 * One quality-analysis attempt. Expected outcomes (identity superseded, plan
 * gone) are recorded on the job itself; anything unexpected propagates so the
 * queue applies its bounded retry/backoff (2 attempts, then `failed`).
 */
export async function runQualityAnalysis(row, claim) {
  try {
    const report = await analyzeSavedPresentation(row, { job: { filter: claim } });
    logger.info('quality.analysis_completed', {
      presentationId: String(row._id), slides: report.summary.slideCount, findings: report.summary.total,
    });
  } catch (error) {
    const expected = error instanceof ApiError && (error.statusCode === 409 || error.statusCode === 422);
    if (!expected) throw error;
    const stale = await Presentation.updateOne(
      claim,
      { $set: { qualityStatus: 'failed', qualityError: error.message }, $unset: { qualityWork: 1 } },
      { timestamps: false },
    );
    if (stale.matchedCount) {
      logger.warn('quality.analysis_superseded', { presentationId: String(row._id), code: error.code });
    }
  }
}

/** Claims queued quality jobs on the shared durable-work infrastructure. */
export const startQualityAnalysis = createWorkQueue({
  name: 'quality',
  model: Presentation,
  field: 'qualityWork',
  identityField: 'qualityJob.identity',
  projection: QUALITY_PROJECTION,
  pending: { qualityStatus: { $in: ACTIVE_STATES } },
  started: { qualityStatus: 'processing' },
  exhausted: { qualityStatus: 'failed', qualityError: INTERRUPTED_MESSAGE },
  run: runQualityAnalysis,
});

/** The API envelope: job lifecycle + report freshness, never a stale report as current. */
export function buildQualityState(presentation, identity, { includeReport = true, sourcesBusy = false } = {}) {
  const raw = presentation.qualityReport;
  const parsed = presentationQualityReportSchema.safeParse(raw);
  const stored = parsed.success ? parsed.data : null;
  const invalid = Boolean(raw) && !stored;
  const fresh = Boolean(!sourcesBusy && stored && isQualityReportFresh(stored, identity));
  const savedJobState = presentation.qualityStatus ?? 'none';
  const obsolete = ACTIVE_STATES.includes(savedJobState)
    && (sourcesBusy || !sameQualityIdentity(presentation.qualityJob?.identity, identity));
  const jobState = obsolete ? 'stale' : savedJobState;
  const active = ACTIVE_STATES.includes(jobState);
  const reportStatus = stored ? (fresh ? 'current' : 'stale') : invalid ? 'stale' : 'none';
  const status = active ? jobState
    : fresh ? 'current'
      : jobState === 'failed' ? 'failed'
        : reportStatus === 'stale' || obsolete ? 'stale'
          : 'not_analyzed';
  return {
    status,
    presentationId: identity.presentationId,
    presentationVersion: identity.presentationVersion,
    analysisVersion: identity.analysisVersion,
    reportStatus,
    report: includeReport && fresh ? stored : null,
    staleSince: stored && !fresh ? stored.updatedAt : null,
    sourcesBusy,
    job: {
      status: jobState,
      queuedAt: presentation.qualityJob?.queuedAt ?? null,
      error: jobState === 'failed' ? presentation.qualityError ?? null : null,
      retryable: jobState === 'failed',
    },
    reanalysisAvailable: !sourcesBusy && Boolean(presentation.plan?.slides?.length) && !active && status !== 'current',
  };
}

export function queuedQualityFields(identity, queuedAt = new Date().toISOString(), work = newWork()) {
  return {
    qualityStatus: 'queued', qualityError: null, qualityJob: { identity, queuedAt }, qualityWork: work,
  };
}

/**
 * POST /api/presentations/:presentationId/quality/analyze
 *
 * Returns the current report when one already matches the identity, otherwise
 * queues one job (at most one per presentation — a second request for the same
 * identity shares it, a newer identity replaces the active claim).
 */
export async function requestQualityAnalysis(userId, presentationId) {
  for (let pass = 0; pass < 3; pass += 1) {
    const presentation = await requireOwnedPresentation(userId, presentationId, QUALITY_PROJECTION);
    if (!presentation.plan?.slides?.length) {
      throw ApiError.unprocessable('This presentation has no saved plan to review.');
    }
    const { sources, sourcesBusy } = await readQualityContext(presentation);
    if (sourcesBusy) throw ApiError.conflict('Source files are still processing. Request analysis when they finish.');
    const identity = qualityIdentityFor(presentation, sources);
    const state = buildQualityState(presentation, identity, { includeReport: true });

    if (state.status === 'current') return { ...state, deduplicated: true };
    const active = ACTIVE_STATES.includes(presentation.qualityStatus);
    if (active && sameQualityIdentity(presentation.qualityJob?.identity, identity)) {
      return { ...state, deduplicated: true };
    }

    // Replace the lease together with the identity. A running or retrying
    // attempt must not leave its token, backoff or attempts on the new job.
    const work = newWork();
    if (presentation.qualityStatus === 'queued' && !presentation.qualityWork?.token
      && presentation.qualityWork?.availableAt) {
      work.availableAt = presentation.qualityWork.availableAt;
    }
    const queued = await Presentation.findOneAndUpdate(
      {
        _id: presentation._id, owner: userId, plan: { $ne: null },
        planVersion: planVersionFilter(identity.presentationVersion),
        qualitySourceEpoch: presentation.qualitySourceEpoch ?? null,
        qualityStatus: presentation.qualityStatus ?? null,
        qualityJob: presentation.qualityJob ?? null,
      },
      {
        $set: queuedQualityFields(identity, (active && presentation.qualityJob?.queuedAt) || undefined, work),
      },
      { returnDocument: 'after', timestamps: false },
    ).lean();
    if (queued) {
      startQualityAnalysis();
      return { ...buildQualityState(queued, identity, { includeReport: true }), deduplicated: active };
    }
    // A claim, completion, edit or concurrent POST won; re-read before retrying.
  }
  throw ApiError.conflict('The presentation changed. Please try again.');
}

/**
 * GET /api/presentations/:presentationId/quality[/status]
 * Read-only: verifies source and presentation freshness without recomputing.
 */
export async function getQualityState(userId, presentationId, { includeReport = true } = {}) {
  for (let pass = 0; pass < 3; pass += 1) {
    const row = await requireOwnedPresentation(userId, presentationId, QUALITY_PROJECTION);
    const { sources, sourcesBusy } = await readQualityContext(row);
    const identity = qualityIdentityFor(row, sources);
    if (await Presentation.exists({ _id: row._id, owner: userId, project: row.project,
      planVersion: planVersionFilter(identity.presentationVersion), qualitySourceEpoch: row.qualitySourceEpoch ?? null,
      qualityStatus: row.qualityStatus ?? null, qualityJob: row.qualityJob ?? null,
      'qualityReport.updatedAt': row.qualityReport?.updatedAt ?? null })) {
      return buildQualityState(row, identity, { includeReport, sourcesBusy });
    }
  }
  throw ApiError.conflict('Quality status changed. Check again.');
}

export default {
  requestQualityAnalysis,
  getQualityState,
  getQualityReportState,
  analyzeSavedPresentation,
  startQualityAnalysis,
};
