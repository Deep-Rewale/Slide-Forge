import { randomUUID } from 'node:crypto';
import DocumentContent from '../../../models/DocumentContent.js';
import Presentation from '../../../models/Presentation.js';
import Project from '../../../models/Project.js';
import ApiError from '../../../utils/ApiError.js';
import { REFINEMENT_LIMITS as limits, REFINEMENT_VERSION, refinementProposalSchema } from '../../../validators/refinementSchemas.js';
import { createProvider, getAiStatus } from '../../ai/aiProvider.js';
import { createWorkQueue, newWork } from '../../durableWork.js';
import { currentVersion } from '../workspaceService.js';
import { buildCritiqueState, critiqueIdentityFor, critiqueRevisionFilter, readCritiqueSourceState, requireCritiqueOwner } from './critiqueService.js';
import { needsQualitySourceVisuals, qualityIdentityFor, readQualitySources } from './qualityService.js';
import { readQualityFiles, saveReviewedQualityChange } from './qualityRevisionEdit.js';
import { assertRefinementUndo, headlineOptions, refinementQuality, refinementSources, selectRefinement, validateRefinement } from './refinementEngine.js';

const fields = '+qualitySourceEpoch +critiqueStatus +critiqueJob +critiqueReport +refinementStatus +refinementJob +refinementError';
const metadata = `owner project status planVersion title objective audience visualStyle sourceFiles ${fields}`;
const processing = ['queued', 'processing'];
const availableSlot = [...processing, 'ready'];
const unavailable = 'AI refinement is unavailable with the current server configuration.';
const interrupted = 'Refinement was interrupted. Request another proposal to retry.';
const stale = () => ApiError.conflict('The saved deck, sources, or AI critique changed. Review the current revision before requesting another proposal.');
const expired = () => new ApiError(410, 'The proposal expired. Request another proposal.', 'PROPOSAL_EXPIRED');
const conflict = () => ApiError.conflict('This proposal is no longer awaiting review.');

function hasSources(row, sources) {
  const extracted = new Set(sources.documents.map(({ file }) => String(file)));
  return (row.sourceFiles ?? []).every((id) => sources.states.get(String(id)) === 'processed' && extracted.has(String(id)));
}

function snapshotFor(row, sources) {
  const review = buildCritiqueState(row, sources, { includeReport: true });
  const { key } = critiqueIdentityFor(row, sources);
  return { report: review.report, key, sourcesReady: hasSources(row, sources) };
}

function jobMatches(row, snapshot) {
  const job = row.refinementJob;
  return Boolean(snapshot.report && snapshot.sourcesReady && job
    && job.engineVersion === REFINEMENT_VERSION
    && job.key === snapshot.key && job.critiqueId === row.critiqueJob?.id
    && job.critiqueAnalyzedAt === snapshot.report.analyzedAt && job.planVersion === currentVersion(row));
}

function overview(row, snapshot, { includeProposal = false, includeEligibility = false } = {}) {
  const job = row.refinementJob;
  let status = row.refinementStatus ?? 'none';
  let proposal = null;
  if (job && !['applied', 'rejected'].includes(status)) {
    if (new Date(job.expiresAt).getTime() <= Date.now()) status = 'expired';
    else if (!jobMatches(row, snapshot)) status = 'stale';
    else if (status === 'ready' && includeProposal) {
      const parsed = refinementProposalSchema.safeParse(row.refinementProposal);
      if (parsed.success && parsed.data.id === job.id && parsed.data.findingId === job.findingId
        && parsed.data.presentationId === String(row._id) && parsed.data.planVersion === job.planVersion
        && parsed.data.critiqueAnalyzedAt === job.critiqueAnalyzedAt
        && parsed.data.expiresAt === new Date(job.expiresAt).toISOString()
        && JSON.stringify(parsed.data.sourceRevisions) === JSON.stringify(snapshot.report.sourceRevisions)) {
        proposal = parsed.data;
      } else status = 'stale';
    }
  }
  const providerAvailable = getAiStatus().configured;
  return {
    presentationVersion: currentVersion(row),
    critiqueAnalyzedAt: snapshot.report?.analyzedAt ?? null,
    providerAvailable,
    ...(includeEligibility && { eligibleFindingIds: snapshot.sourcesReady
      ? (snapshot.report?.findings ?? []).filter((finding) => headlineOptions(row, finding).length).map(({ id }) => id)
      : [] }),
    latest: job ? {
      id: job.id, findingId: job.findingId, planVersion: job.planVersion, status,
      expiresAt: new Date(job.expiresAt).toISOString(),
      ...(status === 'failed' && { error: row.refinementError || interrupted }),
      proposal,
    } : null,
  };
}

const critiqueFence = (row) => ({
  'critiqueJob.id': row.critiqueJob?.id ?? null,
  critiqueStatus: row.critiqueStatus ?? null,
  'critiqueReport.analyzedAt': row.critiqueReport?.analyzedAt ?? null,
});

const slotFence = (row) => ({
  'refinementJob.id': row.refinementJob?.id ?? null,
  refinementStatus: row.refinementStatus ?? null,
});

function snapshotFence(row) {
  return { ...critiqueRevisionFilter(row), ...critiqueFence(row), ...slotFence(row) };
}

export async function getRefinement(userId, presentationId, proposalId, { includeProposal = true, includeEligibility = !proposalId } = {}) {
  const projection = proposalId ? `${metadata}${includeProposal ? ' +refinementProposal' : ''}` : `${fields} +refinementProposal`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const row = await requireCritiqueOwner(userId, presentationId, projection);
    if (proposalId && row.refinementJob?.id !== proposalId) throw ApiError.notFound('Proposal not found.');
    const sources = await readCritiqueSourceState(row);
    const result = overview(row, snapshotFor(row, sources), { includeProposal, includeEligibility });
    if (await Presentation.exists(snapshotFence(row))) return result;
  }
  throw stale();
}

export async function requestRefinement(userId, presentationId, input) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const row = await requireCritiqueOwner(userId, presentationId, `${fields} +refinementProposal`);
    if (!getAiStatus().configured) throw ApiError.serviceUnavailable(unavailable);
    if (currentVersion(row) !== input.planVersion || input.planVersion === Number.MAX_SAFE_INTEGER
      || ['analyzing', 'generating'].includes(row.status)) throw stale();
    const snapshot = snapshotFor(row, await readCritiqueSourceState(row));
    if (!snapshot.sourcesReady || snapshot.report?.analyzedAt !== input.critiqueAnalyzedAt) throw stale();
    const finding = snapshot.report.findings.find(({ id }) => id === input.findingId);
    if (!headlineOptions(row, finding).length) {
      throw ApiError.unprocessable('This critique finding requires manual review.');
    }
    const current = overview(row, snapshot, { includeProposal: true });
    const fence = { ...snapshotFence(row), status: row.status };
    if (availableSlot.includes(current.latest?.status)) {
      if (!await Presentation.exists(fence)) continue;
      if (current.latest.findingId !== finding.id) throw ApiError.conflict('Review the outstanding proposal before requesting another.');
      return { ...current, deduplicated: true };
    }
    const createdAt = new Date();
    const job = {
      id: randomUUID(), key: snapshot.key, critiqueId: row.critiqueJob.id, planVersion: input.planVersion,
      critiqueAnalyzedAt: snapshot.report.analyzedAt, findingId: finding.id, engineVersion: REFINEMENT_VERSION,
      createdAt, expiresAt: new Date(createdAt.getTime() + limits.lifetimeMs),
    };
    const updated = await Presentation.updateOne(fence, {
      $set: { refinementStatus: 'queued', refinementJob: job, refinementWork: newWork(), refinementError: null },
      $unset: { refinementProposal: 1 },
    }, { timestamps: false });
    if (!updated.matchedCount) continue;
    startRefinement();
    return { ...overview({ ...row, refinementStatus: 'queued', refinementJob: job }, snapshot), deduplicated: false };
  }
  throw stale();
}

async function loadContext(row, finding) {
  const slide = row.plan.slides[finding.slideNumber - 1];
  const referenced = new Set((slide.sourceReferences ?? []).map(({ fileId }) => fileId));
  const ids = (row.sourceFiles ?? []).filter((id) => referenced.has(String(id)));
  const [documents, visuals] = await Promise.all([
    ids.length ? DocumentContent.find({ project: row.project, file: { $in: ids } })
      .select('file fileName textBlocks sections tables sheets images.name images.ocr.text images.source sourceReferences').lean() : [],
    readQualitySources(row, needsQualitySourceVisuals(row.plan)),
  ]);
  return { excerpts: refinementSources(slide, documents), visuals };
}

const jobValidUntil = () => ({ 'refinementJob.expiresAt': { $gt: new Date() } });

export async function runRefinement(row, claim) {
  const signal = AbortSignal.timeout(limits.deadlineMs);
  const job = row.refinementJob;
  const guard = { ...critiqueRevisionFilter(row), ...critiqueFence(row), ...claim };
  const terminal = (status, filter, error = null, proposal) => Presentation.updateOne(filter, {
    $set: { refinementStatus: status, refinementError: error, ...(proposal && { refinementProposal: proposal }) },
    $unset: { refinementWork: 1 },
  }, { timestamps: false });
  async function check() {
    signal.throwIfAborted();
    if (new Date(job.expiresAt).getTime() <= Date.now()) throw expired();
    const sources = await readCritiqueSourceState(row);
    const snapshot = snapshotFor(row, sources);
    if (!jobMatches(row, snapshot) || !await Project.exists({ _id: row.project, user: row.owner })
      || !await Presentation.exists({ ...guard, ...jobValidUntil() })) throw stale();
    return snapshot.report;
  }
  try {
    const report = await check();
    const finding = report.findings.find(({ id }) => id === job.findingId);
    const options = headlineOptions(row, finding);
    if (!options.length) throw ApiError.unprocessable('This critique finding requires manual review.');
    await assertRefinementUndo(row);
    const { excerpts, visuals } = await loadContext(row, finding);
    const before = refinementQuality(row, visuals);
    await check();
    const operation = await selectRefinement({ row, finding, options, excerpts, deterministic: before, provider: createProvider(), signal });
    const { unresolved } = validateRefinement(row, finding, operation, visuals, before);
    const proposal = refinementProposalSchema.parse({
      id: job.id, presentationId: String(row._id), planVersion: job.planVersion, findingId: job.findingId,
      critiqueAnalyzedAt: job.critiqueAnalyzedAt, sourceRevisions: report.sourceRevisions,
      engineVersion: REFINEMENT_VERSION, category: 'headline', operation, unresolved,
      checks: { exactSlideText: true, citationsVerified: true, layoutUnchanged: true, noNewDeterministicFindings: true },
      createdAt: new Date(job.createdAt).toISOString(), expiresAt: new Date(job.expiresAt).toISOString(),
    });
    await check();
    if (!(await terminal('ready', { ...guard, ...jobValidUntil() }, null, proposal)).matchedCount) throw stale();
  } catch (error) {
    if (error.statusCode === 409 || error.statusCode === 410) {
      const status = new Date(job.expiresAt).getTime() <= Date.now() ? 'expired' : 'stale';
      await terminal(status, claim);
    } else if (signal.aborted || error instanceof ApiError) {
      const message = signal.aborted ? 'The AI proposal exceeded its time limit. Try again.'
        : error.code === 'AI_QUOTA_EXCEEDED' ? 'The AI provider reached its usage limit. Try again later.'
          : error.statusCode === 422 && !error.message.startsWith('The AI returned') ? error.message
            : 'No valid AI proposal was returned. Retry or make the change manually.';
      if (!(await terminal('failed', { ...guard, ...jobValidUntil() }, message)).matchedCount) {
        await terminal(new Date(job.expiresAt).getTime() <= Date.now() ? 'expired' : 'stale', claim);
      }
    } else throw error;
  }
}

export const startRefinement = createWorkQueue({
  name: 'refinement', model: Presentation, field: 'refinementWork', identityField: 'refinementJob.id',
  pending: { refinementStatus: { $in: processing } }, started: { refinementStatus: 'processing' },
  exhausted: { refinementStatus: 'failed', refinementError: interrupted },
  projection: `${metadata} plan +refinementWork`, run: runRefinement,
});

async function readReady(userId, presentationId, proposalId, { planVersion }, { allowBusy = false } = {}) {
  const row = await requireCritiqueOwner(userId, presentationId, `${fields} +refinementProposal`);
  if (row.refinementJob?.id !== proposalId) throw ApiError.notFound('Proposal not found.');
  if (['applied', 'rejected'].includes(row.refinementStatus)) throw conflict();
  if (new Date(row.refinementJob.expiresAt).getTime() <= Date.now()) throw expired();
  if (currentVersion(row) !== planVersion || (!allowBusy && ['generating', 'analyzing'].includes(row.status))) throw stale();
  const sources = await readCritiqueSourceState(row);
  const snapshot = snapshotFor(row, sources);
  const { latest } = overview(row, snapshot, { includeProposal: true });
  if (latest.status === 'stale') throw stale();
  if (latest.status !== 'ready') throw conflict();
  const finding = snapshot.report.findings.find(({ id }) => id === latest.findingId);
  if (!finding) throw stale();
  return { row, proposal: latest.proposal, finding };
}

export async function rejectRefinement(userId, presentationId, proposalId, input) {
  const { row } = await readReady(userId, presentationId, proposalId, input, { allowBusy: true });
  const update = await Presentation.updateOne({ ...snapshotFence(row), ...jobValidUntil() }, {
    $set: { refinementStatus: 'rejected', refinementError: null }, $unset: { refinementProposal: 1 },
  }, { timestamps: false });
  if (!update.matchedCount) throw conflict();
  return { id: proposalId, status: 'rejected' };
}

export async function applyRefinement(userId, presentationId, proposalId, input) {
  const { row, finding, proposal } = await readReady(userId, presentationId, proposalId, input);
  await assertRefinementUndo(row);
  const { visuals } = await loadContext(row, finding);
  const { plan } = validateRefinement(row, finding, proposal.operation, visuals);
  const files = await readQualityFiles(row);
  const sources = await readCritiqueSourceState(row);
  if (!jobMatches(row, snapshotFor(row, sources))) throw stale();
  const available = new Set(files.filter(({ processingStatus }) => processingStatus === 'processed').map(({ _id }) => String(_id)));
  if ((row.sourceFiles ?? []).some((id) => !available.has(String(id)))) throw stale();
  const saved = await saveReviewedQualityChange({
    presentation: row, files, identity: qualityIdentityFor(row, sources.documents), plan, checkpoint: { reason: 'before-refinement' },
    fence: { ...critiqueFence(row), ...slotFence(row), ...jobValidUntil() },
    lifecycle: { $set: { refinementStatus: 'applied', refinementError: null }, $unset: { refinementProposal: 1 } },
  });
  if (!saved) throw stale();
  return { ...saved, refinement: { id: proposalId, status: 'applied' } };
}
