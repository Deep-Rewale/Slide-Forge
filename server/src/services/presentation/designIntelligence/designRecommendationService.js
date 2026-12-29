import { randomUUID } from 'node:crypto';
import Presentation from '../../../models/Presentation.js';
import Project from '../../../models/Project.js';
import ApiError from '../../../utils/ApiError.js';
import { createProvider, getAiStatus, resolveAiConfig } from '../../ai/aiProvider.js';
import { createWorkQueue, newWork } from '../../durableWork.js';
import { requireOwnedPresentation } from '../../presentationService.js';
import { listRecommendationAssets, validatePictureChanges } from '../../visualAssets/catalogService.js';
import { collectPlanReferences } from '../../ai/citations.js';
import { readSnapshotSources, sameSourceRevisions, snapshotHash, versionFence } from '../presentationSnapshots.js';
import { loadSourceDocuments } from '../renderPresentationService.js';
import { currentVersion, prepareEditedPlan } from '../workspaceService.js';
import { planSupportsUndo, readQualityFiles, saveReviewedQualityChange } from '../quality/qualityRevisionEdit.js';
import { qualityIdentityFor } from '../quality/qualityService.js';
import { sourceRevisionsFor } from '../quality/qualityFreshness.js';
import { checkDesignWrite } from '../design/designWrites.js';
import { pictureKey } from '../design/ownedPictures.js';
import { editedPlanSchema } from '../../../validators/planEditingSchemas.js';
import { DESIGN_LIMITS as limits, DESIGN_RECOMMENDATION_VERSION as version, designWritesEnabled } from './contract.js';
import { validatePreference } from './candidates.js';
import { recommendDesign, reconstructDesign } from './recommend.js';
import { isStandardSwitch, manualDesign, manualLayoutOptions } from './manualDesign.js';

const fields = '+designStatus +designJob +designProposal +designError +qualitySourceEpoch';
const active = ['queued', 'processing'];
const busy = (row) => ['analyzing', 'generating'].includes(row.status);
const outdated = () => ApiError.conflict('The saved presentation, its sources, or the design configuration changed. Request a new recommendation.');
const canceled = new Map();

function providerFingerprint() {
  const { provider, model, configured } = getAiStatus();
  return snapshotHash({ provider, model, configured, ...(configured && { timeout: resolveAiConfig().timeoutMs }) });
}

function identity(row, sources) {
  return snapshotHash([version, String(row._id), currentVersion(row), row.qualitySourceEpoch ?? null,
    row.plan, row.objective, row.audience, row.requestedSlideCount, row.visualStyle,
    sources.revisions, providerFingerprint()]);
}

function fence(row) {
  return { _id: row._id, owner: row.owner, project: row.project,
    planVersion: versionFence(currentVersion(row)), qualitySourceEpoch: row.qualitySourceEpoch ?? null,
    'designJob.id': row.designJob?.id ?? null, designStatus: row.designStatus ?? null };
}

function assertEditable(row, planVersion, operation) {
  if (!designWritesEnabled() && !isStandardSwitch(operation)) {
    throw ApiError.unprocessable('Premium design edits are disabled on this server.');
  }
  if (!row.plan || busy(row) || currentVersion(row) !== planVersion) throw outdated();
}

async function readContext(row, sourceDocuments) {
  const [assets, documents] = await Promise.all([
    listRecommendationAssets(row),
    sourceDocuments ?? loadSourceDocuments(row, { includeImages: false }),
  ]);
  return { assets, documents, assetStamp: snapshotHash(assets.map(({ ref, checksum }) => [ref, checksum])) };
}

const expired = (job) => new Date(job.expiresAt).getTime() <= Date.now();
const liveJob = () => ({ 'designJob.expiresAt': { $gt: new Date() } });

function statusFor(row, sources) {
  const job = row.designJob;
  let status = row.designStatus ?? 'none';
  if (job && !['applied', 'rejected', 'failed', 'stale'].includes(status)) {
    if (expired(job)) status = 'expired';
    else if (!sources.ready || job.key !== identity(row, sources)) status = 'stale';
  }
  return { status, id: job?.id ?? null, planVersion: currentVersion(row), writesEnabled: designWritesEnabled(),
    ...(status === 'failed' && { error: row.designError ?? 'The recommendation was interrupted. Try again.' }),
    ...(status === 'ready' && { summary: row.designProposal?.summary }) };
}

/** Opt-in planning uses the same engine inside the original planning claim. */
export async function designNewPlan(row, documents, baseline, outerSignal) {
  const request = row.designRequest;
  if (!request || request.mode === 'standard' || !designWritesEnabled()) return null;
  const signal = AbortSignal.any([outerSignal, AbortSignal.timeout(limits.deadlineMs)]);
  const sources = await readSnapshotSources(row);
  if (!sources.ready || !sameSourceRevisions(sources.revisions, sourceRevisionsFor(row.sourceFiles, documents))) return null;
  const contextRow = { ...row, plan: baseline };
  const context = await readContext(contextRow, documents);
  const provider = request.mode === 'automatic' && getAiStatus().configured ? createProvider() : null;
  const beforeProvider = providerFingerprint();
  const proposal = await recommendDesign({ row: contextRow, request, ...context, provider, signal,
    deterministic: request.mode === 'preferred' });
  if (beforeProvider !== providerFingerprint() || !designWritesEnabled()) return null;
  await validatePictureChanges(contextRow, proposal.plan, { all: true });
  const latest = await readSnapshotSources(row);
  return latest.ready && sameSourceRevisions(sources.revisions, latest.revisions) ? proposal : null;
}

export async function requestDesign(userId, id, input) {
  for (let pass = 0; pass < 3; pass++) {
    const row = await requireOwnedPresentation(userId, id, fields);
    assertEditable(row, input.planVersion, input.manual);
    if (!planSupportsUndo(row.plan)) throw ApiError.unprocessable('This saved plan cannot be edited and undone without changing its data.');
    if (input.design && !validatePreference(row.plan, input.design)) throw ApiError.unprocessable('The requested theme conflicts with an existing theme pin.');
    const sources = await readSnapshotSources(row);
    if (!sources.ready) throw outdated();
    const state = statusFor(row, sources);
    const inputHash = snapshotHash(input.manual ? [input.manual] : [input.design, Boolean(input.deterministic)]);
    const matching = inputHash === row.designJob?.inputHash;
    if (active.includes(state.status) || state.status === 'ready' && matching) {
      if (!await Presentation.exists(fence(row))) continue;
      if (!matching) throw ApiError.conflict('Review or cancel the current design recommendation first.');
      return { ...state, deduplicated: true };
    }
    const job = { id: randomUUID(), key: identity(row, sources),
      ...(input.manual ? { manual: input.manual } : { request: input.design, deterministic: Boolean(input.deterministic) }),
      inputHash, expiresAt: new Date(Date.now() + limits.lifetimeMs) };
    const result = await Presentation.updateOne({ ...fence(row), status: row.status, updatedAt: row.updatedAt }, {
      $set: { designStatus: 'queued', designJob: job, designWork: newWork() },
      $unset: { designProposal: 1, designError: 1 },
    }, { timestamps: false });
    if (!result.matchedCount) continue;
    startDesignRecommendation();
    return { status: 'queued', id: job.id, planVersion: input.planVersion, writesEnabled: designWritesEnabled(), deduplicated: false };
  }
  throw outdated();
}

async function runDesignRecommendation(row, claim) {
  const job = row.designJob;
  const controller = new AbortController();
  canceled.set(job.id, controller);
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(limits.deadlineMs)]);
  const guard = { ...fence(row), ...claim };
  async function check() {
    if (controller.signal.aborted || expired(job) || (!designWritesEnabled() && !isStandardSwitch(job.manual))) throw outdated();
    const sources = await readSnapshotSources(row);
    if (job.key !== identity(row, sources) || !sources.ready || !await Presentation.exists(guard)
      || !await Project.exists({ _id: row.project, user: row.owner })) throw outdated();
  }
  async function finish(status, extra, filter = guard) {
    return Presentation.updateOne(filter,
      { $set: { designStatus: status, ...extra }, $unset: { designWork: 1 } }, { timestamps: false });
  }
  try {
    await check();
    const context = await readContext(row, job.manual ? [] : undefined);
    const provider = !job.manual && !job.deterministic && getAiStatus().configured ? createProvider() : null;
    const output = job.manual ? manualDesign({ row, operation: job.manual, ...context })
      : await recommendDesign({ row, request: job.request, allowContinuation: true, ...context, provider, signal,
        check, deterministic: job.deterministic });
    await validatePictureChanges(row, output.plan);
    await check();
    const stored = { summary: output.summary, ...(job.manual ? {} : { choice: output.choice }), assets: context.assetStamp,
      hash: snapshotHash(job.manual ? [output.plan, output.style] : output.plan) };
    if (!(await finish('ready', { designProposal: stored }, { ...guard, ...liveJob() })).matchedCount) throw outdated();
  } catch (error) {
    if (error.statusCode === 409) await finish(expired(job) ? 'expired' : 'stale', {}, claim);
    else if (error instanceof ApiError) await finish('failed', { designError: error.statusCode === 422 ? error.message
      : 'Source pictures or evidence could not be loaded. Try the recommendation again.' });
    else throw error;
  } finally {
    canceled.delete(job.id);
  }
}

export const startDesignRecommendation = createWorkQueue({
  name: 'design', model: Presentation, field: 'designWork', identityField: 'designJob.id',
  pending: { designStatus: { $in: active } }, started: { designStatus: 'processing' },
  exhausted: { designStatus: 'failed', designError: 'Design recommendation was interrupted. Try again.' },
  projection: `${fields} +designWork`, run: runDesignRecommendation,
});

export async function getDesign(userId, id, { preview = false } = {}) {
  const row = await requireOwnedPresentation(userId, id, fields);
  if (!row.designJob) return statusFor(row, {});
  const state = statusFor(row, await readSnapshotSources(row));
  if (state.status !== 'ready' || !preview) return state;
  const reconstructed = await reconstruct(row);
  if (!reconstructed || statusFor(row, await readSnapshotSources(row)).status !== 'ready'
    || !await Presentation.exists({ ...fence(row), ...liveJob() })) return { ...state, status: 'stale', summary: null };
  return { ...state, preview: reconstructed.plan, previewStyle: reconstructed.style, visuals: reconstructed.context.assets };
}

export async function getDesignLayouts(userId, id, { planVersion, slideNumber }) {
  const row = await requireOwnedPresentation(userId, id, fields);
  assertEditable(row, planVersion);
  const sources = await readSnapshotSources(row);
  if (!sources.ready) throw outdated();
  const assets = await listRecommendationAssets(row);
  const result = manualLayoutOptions({ row, slideNumber, assets });
  if (identity(row, sources) !== identity(row, await readSnapshotSources(row)) || !await Presentation.exists(fence(row))) throw outdated();
  return result;
}

async function reconstruct(row) {
  const stored = row.designProposal;
  if (!stored || stored.summary?.version !== version) return null;
  const operation = row.designJob.manual;
  if (!designWritesEnabled() && !isStandardSwitch(operation)) return null;
  const context = await readContext(row, operation ? [] : undefined);
  if (stored.assets !== context.assetStamp) return null;
  try {
    const proposal = operation ? manualDesign({ row, operation, ...context })
      : reconstructDesign({ row, choice: stored.choice, request: row.designJob.request, ...context, allowContinuation: true });
    return proposal && snapshotHash(operation ? [proposal.plan, proposal.style] : proposal.plan) === stored.hash
      ? { ...proposal, context } : null;
  } catch (error) {
    if (error.statusCode === 422) return null;
    throw error;
  }
}

export async function acceptDesign(userId, id, jobId, { planVersion }) {
  const row = await requireOwnedPresentation(userId, id, fields);
  assertEditable(row, planVersion, row.designJob?.manual);
  const sources = await readSnapshotSources(row);
  const current = statusFor(row, sources);
  if (current.id !== jobId || current.status !== 'ready') throw outdated();
  const proposal = await reconstruct(row);
  if (!proposal) throw outdated();
  if (!proposal.changes.length) throw ApiError.unprocessable('This recommendation has no eligible saved changes.');
  const visuals = new Map(proposal.context.assets.map((asset) => [pictureKey(asset.ref), asset]));
  checkDesignWrite(row.plan, proposal.plan, visuals);
  await validatePictureChanges(row, proposal.plan);
  const parsed = editedPlanSchema.parse(proposal.plan);
  const roundTrip = await prepareEditedPlan(row, parsed);
  if (snapshotHash(editedPlanSchema.parse(roundTrip)) !== snapshotHash(parsed)
    || snapshotHash(roundTrip.slides.map(({ sourceReferences }) => sourceReferences))
    !== snapshotHash(proposal.plan.slides.map(({ sourceReferences }) => sourceReferences))) {
    throw ApiError.unprocessable('The recommended design cannot round-trip without changing saved content.');
  }
  const [latest, files] = await Promise.all([readSnapshotSources(row), readQualityFiles(row)]);
  if (statusFor(row, latest).status !== 'ready') throw outdated();
  const result = await saveReviewedQualityChange({ presentation: row, plan: proposal.plan, files,
    identity: { ...qualityIdentityFor(row, []), sourceRevisions: latest.revisions },
    fence: { ...fence(row), ...liveJob() }, checkpoint: { reason: 'before-design', required: true },
    lifecycle: { $set: { slideCount: proposal.plan.slides.length, sourceReferences: collectPlanReferences(proposal.plan),
      ...(isStandardSwitch(row.designJob.manual) && { visualStyle: proposal.style }),
      designStatus: 'applied' }, $unset: { designProposal: 1 } },
  });
  if (!result) throw outdated();
  return result;
}

export async function rejectDesign(userId, id, jobId, { planVersion }) {
  const row = await requireOwnedPresentation(userId, id, fields);
  if (currentVersion(row) !== planVersion || row.designJob?.id !== jobId || row.designStatus === 'applied') throw outdated();
  const update = await Presentation.updateOne(fence(row), { $set: { designStatus: 'rejected' },
    $unset: { designProposal: 1, designWork: 1, designError: 1 } }, { timestamps: false });
  if (!update.matchedCount) throw outdated();
  canceled.get(jobId)?.abort();
  return { id: jobId, status: 'rejected', planVersion, writesEnabled: designWritesEnabled() };
}
