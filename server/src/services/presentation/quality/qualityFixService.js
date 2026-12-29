import { createHmac, timingSafeEqual } from 'node:crypto';
import env from '../../../config/env.js';
import ApiError from '../../../utils/ApiError.js';
import logger from '../../../utils/logger.js';
import { requireOwnedPresentation } from '../../presentationService.js';
import { currentVersion } from '../workspaceService.js';
import { renderPlanSchema } from '../pptx/pptxRenderer.js';
import { resolveTheme } from '../pptx/pptxTheme.js';
import { measurePresentationQuality } from './qualityEngine.js';
import { planQualityFixes } from './qualityFixEngine.js';
import { sameQualityIdentity } from './qualityFreshness.js';
import { createsQualityFinding, planSupportsUndo, readQualityFiles, saveReviewedQualityChange } from './qualityRevisionEdit.js';
import {
  buildQualityState, needsQualitySourceVisuals, qualityIdentityFor, QUALITY_RENDER_LIMITS, readQualitySources,
} from './qualityService.js';

const changed = () => ApiError.conflict('The presentation, source files, or quality report changed. Review the current revision and preview the fixes again.');

function assertSourcesReady(identity, files) {
  const ready = new Set(files.filter(({ processingStatus }) => processingStatus === 'processed').map(({ _id }) => String(_id)));
  if (identity.sourceRevisions.some(({ fileId, documentId }) => !documentId || !ready.has(fileId))) {
    throw ApiError.conflict('A source is unavailable or still being processed. Review the source files and run quality analysis again.');
  }
}

function tokenFor(userId, preview) {
  return createHmac('sha256', env.jwt.secret)
    .update('slideforge/quality-fix/v1\0')
    .update(JSON.stringify([String(userId), preview]))
    .digest('hex');
}

async function buildPreview(userId, presentationId, input) {
  const presentation = await requireOwnedPresentation(userId, presentationId, '+qualityReport +qualitySourceEpoch');
  if (String(presentation.owner) !== String(userId)) throw ApiError.notFound('Presentation not found.');
  if (!presentation.plan?.slides?.length) throw ApiError.unprocessable('This presentation has no saved plan to fix.');
  if (currentVersion(presentation) !== input.planVersion || ['analyzing', 'generating'].includes(presentation.status)
    || input.planVersion === Number.MAX_SAFE_INTEGER) throw changed();

  const files = await readQualityFiles(presentation);
  const sources = await readQualitySources(presentation, needsQualitySourceVisuals(presentation.plan));
  const identity = qualityIdentityFor(presentation, sources);
  const state = buildQualityState(presentation, identity);
  if (state.status !== 'current' || state.report.updatedAt !== input.reportUpdatedAt) throw changed();
  assertSourcesReady(identity, files);
  const byId = new Map(state.report.findings.map((finding) => [finding.id, finding]));
  const findings = [...input.findingIds].sort().map((id) => byId.get(id));
  if (findings.some((finding) => !finding)) throw ApiError.unprocessable('A selected finding is not in the current report.');
  if (findings.some((finding) => !finding.autoFixable)) throw ApiError.unprocessable('A selected finding requires manual correction.');

  const { plan, operations, error } = planQualityFixes({
    plan: presentation.plan, theme: resolveTheme(presentation.visualStyle), findings,
  });
  if (error) throw ApiError.unprocessable(error);
  // Check the existing editor and export contracts without persisting their
  // transformed copies (which could rewrite old placements or citation labels).
  if (!planSupportsUndo(presentation.plan) || !planSupportsUndo(plan)
    || !renderPlanSchema.safeParse(plan).success) {
    throw ApiError.unprocessable('Automatic fixes require a presentation that can be saved and undone with the current editor.');
  }
  const context = {
    visualStyle: presentation.visualStyle, sourceFiles: presentation.sourceFiles,
    sourceDocuments: sources, renderLimits: QUALITY_RENDER_LIMITS,
  };
  const before = measurePresentationQuality({ ...context, plan: presentation.plan });
  const after = measurePresentationQuality({ ...context, plan });
  if (createsQualityFinding(before.findings, after.findings)) {
    throw ApiError.unprocessable('The proposed fixes would introduce another quality issue. Adjust the layout manually.');
  }

  const preview = {
    ...identity,
    reportUpdatedAt: state.report.updatedAt,
    operations,
  };
  return { presentation, identity, plan, preview, confirmationToken: tokenFor(userId, preview) };
}

export async function previewQualityFixes(userId, presentationId, input) {
  const { preview, confirmationToken } = await buildPreview(userId, presentationId, input);
  return { ...preview, confirmationToken };
}

export async function applyQualityFixes(userId, presentationId, input) {
  const { presentation, identity, plan, preview, confirmationToken } = await buildPreview(userId, presentationId, input);
  if (!timingSafeEqual(Buffer.from(input.confirmationToken, 'hex'), Buffer.from(confirmationToken, 'hex'))) throw changed();

  // Check the source tuple again. Normal parser writes and deletes fence
  // this single-document CAS before replacing/removing DocumentContent.
  const files = await readQualityFiles(presentation);
  const finalIdentity = qualityIdentityFor(presentation, await readQualitySources(presentation));
  assertSourcesReady(finalIdentity, files);
  if (!sameQualityIdentity(identity, finalIdentity)) throw changed();
  const saved = await saveReviewedQualityChange({ presentation, files, identity, plan, checkpoint: { reason: 'before-fix' }, fence: {
    qualityStatus: presentation.qualityStatus ?? null,
    'qualityReport.updatedAt': preview.reportUpdatedAt,
    'qualityReport.presentationVersion': identity.presentationVersion,
    'qualityReport.analysisVersion': identity.analysisVersion,
  } });
  if (!saved) throw changed();
  logger.info('quality.fixes_applied', {
    presentationId, presentationVersion: saved.presentation.planVersion, fixes: preview.operations.length,
  });
  return {
    ...saved,
    appliedFindingIds: preview.operations.map(({ findingId }) => findingId),
  };
}
