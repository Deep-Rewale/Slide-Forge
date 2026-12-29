import { createHash, randomUUID } from 'node:crypto';
import Presentation from '../../../models/Presentation.js';
import Project from '../../../models/Project.js';
import UploadedFile from '../../../models/UploadedFile.js';
import DocumentContent from '../../../models/DocumentContent.js';
import ApiError from '../../../utils/ApiError.js';
import { CRITIQUE_LIMITS, CRITIQUE_VERSION, critiqueReportSchema } from '../../../validators/critiqueSchemas.js';
import { createProvider, getAiStatus } from '../../ai/aiProvider.js';
import { createWorkQueue, newWork } from '../../durableWork.js';
import { requireOwnedPresentation } from '../../presentationService.js';
import { sourceRevisionsFor } from './qualityFreshness.js';
import { QUALITY_RENDER_LIMITS, needsQualitySourceVisuals, planVersionFilter, readQualitySources } from './qualityService.js';
import { qualityAnalysisVersion } from './qualityEngine.js';
import { reviewPresentation } from './critiqueEngine.js';

const active = ['queued', 'processing'];
const privateFields = '+qualitySourceEpoch +critiqueStatus +critiqueJob +critiqueError';
const revisionFields = 'owner project planVersion title objective audience visualStyle status sourceFiles';
const metadata = `${revisionFields} plan.slides.slideNumber ${privateFields}`;
const interrupted = 'AI review was interrupted. Request another review to retry.';
const unavailable = 'AI review is unavailable with the current server configuration.';

async function readCritiqueDocuments(row, states) {
  const cited = new Set(row.plan.slides.flatMap(({ sourceReferences }) => (sourceReferences ?? []).map(({ fileId }) => String(fileId))));
  const files = [...states].filter(([, status]) => status === 'processed').map(([fileId]) => fileId);
  const visuals = 'file fileName tables sheets images.contentType';
  const read = (ids, fields) => ids.length
    ? DocumentContent.find({ project: row.project, file: { $in: ids } }).select(fields).lean()
    : [];
  const [withExcerpts, visualOnly] = await Promise.all([
    read(files.filter((id) => cited.has(id)), `${visuals} textBlocks sections images.ocr.text images.source images.name`),
    needsQualitySourceVisuals(row.plan) ? read(files.filter((id) => !cited.has(id)), visuals) : [],
  ]);
  return [...withExcerpts, ...visualOnly];
}

export async function readCritiqueSourceState(row) {
  const [documents, files] = await Promise.all([
    readQualitySources(row),
    UploadedFile.find({ project: row.project, _id: { $in: row.sourceFiles } }).select('processingStatus').lean(),
  ]);
  const states = new Map(files.map((file) => [String(file._id), file.processingStatus]));
  return {
    documents, states,
    busy: files.some(({ processingStatus }) => ['uploaded', 'processing'].includes(processingStatus)),
  };
}

export function critiqueIdentityFor(row, sources, ai = getAiStatus()) {
  const identity = {
    presentationId: String(row._id),
    presentationVersion: row.planVersion ?? 0,
    sourceRevisions: sourceRevisionsFor(row.sourceFiles ?? [], sources.documents),
    engineVersion: CRITIQUE_VERSION,
    provider: ai.provider,
    model: ai.model,
  };
  const key = createHash('sha256').update(JSON.stringify([
    identity, row.title, row.objective, row.audience, row.visualStyle, row.qualitySourceEpoch ?? 0,
    identity.sourceRevisions.map(({ fileId }) => sources.states.get(fileId) ?? null),
    qualityAnalysisVersion(QUALITY_RENDER_LIMITS),
  ])).digest('hex');
  return { identity, key };
}

export function critiqueRevisionFilter(row) {
  return {
    _id: row._id, owner: row.owner, project: row.project,
    planVersion: planVersionFilter(row.planVersion ?? 0),
    qualitySourceEpoch: row.qualitySourceEpoch ?? null,
    title: row.title ?? null, objective: row.objective ?? null, audience: row.audience ?? null,
    visualStyle: row.visualStyle ?? null,
    status: { $ne: 'analyzing' },
  };
}

export function buildCritiqueState(row, sources, { includeReport = false } = {}) {
  const ai = getAiStatus();
  const { identity, key } = critiqueIdentityFor(row, sources, ai);
  const jobMatches = row.status !== 'analyzing' && !sources.busy && row.critiqueJob?.key === key;
  const matchingReport = jobMatches && row.critiqueStatus === 'complete';
  const parsed = includeReport && matchingReport ? critiqueReportSchema.safeParse(row.critiqueReport) : null;
  const current = matchingReport && (!includeReport || (parsed.success
    && parsed.data.presentationVersion === identity.presentationVersion
    && parsed.data.presentationId === identity.presentationId
    && parsed.data.engineVersion === identity.engineVersion
    && parsed.data.provider === identity.provider && parsed.data.model === identity.model
    && JSON.stringify(parsed.data.sourceRevisions) === JSON.stringify(identity.sourceRevisions)));
  const status = current ? 'current'
    : !ai.configured ? 'unavailable'
      : jobMatches && (active.includes(row.critiqueStatus) || row.critiqueStatus === 'failed') ? row.critiqueStatus
        : row.critiqueJob ? 'stale' : 'not_requested';
  return {
    presentationId: identity.presentationId, presentationVersion: identity.presentationVersion,
    status, report: current && includeReport ? parsed.data : null,
    reviewAvailable: ai.configured && !sources.busy && row.status !== 'analyzing'
      && Boolean(row.plan?.slides?.length) && !active.includes(status) && !current,
    error: status === 'failed' ? row.critiqueError || interrupted
      : status === 'unavailable' ? unavailable : null,
    sourcesBusy: sources.busy,
  };
}

export async function requireCritiqueOwner(userId, presentationId, projection) {
  const row = await requireOwnedPresentation(userId, presentationId, projection);
  if (String(row.owner) !== userId) throw ApiError.notFound('Presentation not found.');
  return row;
}

export async function getCritiqueState(userId, presentationId, { includeReport = true } = {}) {
  for (let pass = 0; pass < 3; pass += 1) {
    const row = await requireCritiqueOwner(userId, presentationId, `${metadata}${includeReport ? ' +critiqueReport' : ''}`);
    const sources = row.critiqueJob || row.plan?.slides?.length ? await readCritiqueSourceState(row) : { documents: [], states: new Map(), busy: false };
    // Re-read if the editor, a source publication or a claim changed during the revision read.
    const same = await Presentation.exists({
      ...critiqueRevisionFilter(row), status: row.status,
      'critiqueJob.id': row.critiqueJob?.id ?? null, critiqueStatus: row.critiqueStatus ?? null,
    });
    if (same) return buildCritiqueState(row, sources, { includeReport });
  }
  throw ApiError.conflict('AI review changed. Check its status again.');
}

export async function requestCritique(userId, presentationId, { planVersion }) {
  for (let pass = 0; pass < 3; pass += 1) {
    const row = await requireCritiqueOwner(userId, presentationId, `${metadata} +critiqueReport`);
    if ((row.planVersion ?? 0) !== planVersion || row.status === 'analyzing') {
      throw ApiError.conflict('The saved presentation changed or is being regenerated. Reload and try again.');
    }
    if (!row.plan?.slides?.length || row.plan.slides.length > CRITIQUE_LIMITS.slides) {
      throw ApiError.unprocessable('AI review needs a saved presentation within the supported slide limit.');
    }
    const sources = await readCritiqueSourceState(row);
    const state = buildCritiqueState(row, sources, { includeReport: true });
    const fence = {
      ...critiqueRevisionFilter(row),
      'critiqueJob.id': row.critiqueJob?.id ?? null,
      critiqueStatus: row.critiqueStatus ?? null,
    };
    if (state.status === 'current' || active.includes(state.status)) {
      if (await Presentation.exists(fence)) return { ...state, deduplicated: true };
      continue;
    }
    if (state.status === 'unavailable') throw ApiError.serviceUnavailable(unavailable);
    if (sources.busy) throw ApiError.conflict('Source files are still processing. Try again when they finish.');
    const { key } = critiqueIdentityFor(row, sources);
    const queued = await Presentation.findOneAndUpdate(fence, {
      $set: { critiqueStatus: 'queued', critiqueError: null,
        critiqueJob: { id: randomUUID(), key, queuedAt: new Date() }, critiqueWork: newWork() },
      $unset: { critiqueReport: 1 },
    }, { returnDocument: 'after', timestamps: false, projection: metadata }).lean();
    if (queued) {
      startCritique();
      return { ...buildCritiqueState(queued, sources), deduplicated: false };
    }
  }
  throw ApiError.conflict('The presentation or review changed. Try again.');
}

export async function runCritique(row, claim) {
  const deadline = AbortSignal.timeout(CRITIQUE_LIMITS.deadlineMs);
  const snapshot = critiqueRevisionFilter(row);
  const finish = (status, error, report) => Presentation.updateOne({ ...snapshot, ...claim }, {
    $set: { critiqueStatus: status, critiqueError: error, ...(report ? { critiqueReport: report } : {}) },
    $unset: { critiqueWork: 1 },
  }, { timestamps: false });
  async function checkCurrent() {
    deadline.throwIfAborted();
    if (!await Project.exists({ _id: row.project, user: row.owner })) {
      throw ApiError.conflict('The project is no longer available.');
    }
    const sources = await readCritiqueSourceState(row);
    const revision = critiqueIdentityFor(row, sources);
    if (sources.busy || revision.key !== row.critiqueJob.key || !await Presentation.exists({ ...snapshot, ...claim })) {
      throw ApiError.conflict('The presentation or its sources changed.');
    }
    return { ...sources, ...revision };
  }
  try {
    const { identity, states } = await checkCurrent();
    let provider;
    try {
      provider = createProvider();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      await finish('failed', unavailable);
      return;
    }
    const sources = await readCritiqueDocuments(row, states);
    const result = await reviewPresentation({ presentation: row, sourceDocuments: sources,
      provider, signal: deadline, renderLimits: QUALITY_RENDER_LIMITS, checkCurrent });
    await checkCurrent();
    deadline.throwIfAborted();
    const report = critiqueReportSchema.parse({ ...identity, ...result, analyzedAt: new Date().toISOString() });
    if ((await finish('complete', null, report)).matchedCount) return;
    // A source publish or editor write happened after the final identity read.
    throw ApiError.conflict('The presentation or its sources changed.');
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 409) {
      await Presentation.updateOne(claim, {
        $set: { critiqueStatus: 'stale', critiqueError: null }, $unset: { critiqueWork: 1 },
      }, { timestamps: false });
    } else if (error instanceof ApiError || deadline.aborted) {
      const message = deadline.aborted ? 'AI review exceeded its time limit. Try again.'
        : error.code === 'AI_QUOTA_EXCEEDED' ? 'The AI provider reached its rate or usage limit. Try again later.'
          : error.statusCode === 422 ? 'The AI review did not return valid advisory findings. Try again.'
            : 'The AI provider could not complete the review. Try again later.';
      // Never store provider error text, which can contain untrusted data.
      if (!(await finish('failed', message)).matchedCount) {
        await Presentation.updateOne(claim, {
          $set: { critiqueStatus: 'stale', critiqueError: null }, $unset: { critiqueWork: 1 },
        }, { timestamps: false });
      }
    } else {
      throw error; // the shared queue retries an interrupted/uncommitted attempt
    }
  }
}

export const startCritique = createWorkQueue({
  name: 'critique', model: Presentation, field: 'critiqueWork', identityField: 'critiqueJob.id',
  projection: `${revisionFields} plan ${privateFields} +critiqueWork`,
  pending: { critiqueStatus: { $in: active } }, started: { critiqueStatus: 'processing' },
  exhausted: { critiqueStatus: 'failed', critiqueError: interrupted },
  run: runCritique,
});
