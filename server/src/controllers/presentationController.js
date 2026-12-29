import asyncHandler from '../utils/asyncHandler.js';
import * as presentationService from '../services/presentationService.js';
import * as qualityService from '../services/presentation/quality/qualityService.js';
import { applyQualityFixes, previewQualityFixes } from '../services/presentation/quality/qualityFixService.js';
import { getCritiqueState, requestCritique } from '../services/presentation/quality/critiqueService.js';
import { applyRefinement, getRefinement, rejectRefinement, requestRefinement } from '../services/presentation/quality/refinementService.js';
import { createVersion, getVersion, getVersionAsset, listVersions, restoreVersion } from '../services/presentation/versionService.js';
import ApiError from '../utils/ApiError.js';
import { planVersionSchema } from '../validators/planEditingSchemas.js';
import { exportJobIdSchema } from '../validators/versionSchemas.js';
import { pictureRefSchema } from '../services/presentation/design/ownedPictures.js';
import { acceptDesign, getDesign, getDesignLayouts, rejectDesign, requestDesign } from '../services/presentation/designIntelligence/designRecommendationService.js';

/**
 * Presentation controllers — transport only: validate, delegate, respond.
 * All domain rules (ownership, processing state, AI orchestration) live in
 * presentationService.
 */

/** POST /api/projects/:projectId/presentation-plan → 202 (runs in background) */
export const create = asyncHandler(async (req, res) => {
  const presentation = await presentationService.createPlan(
    req.user.id,
    req.params.id,
    req.body,
  );
  res.status(202).json({ success: true, data: { presentation } });
});

/** GET /api/presentations/:presentationId */
export const get = asyncHandler(async (req, res) => {
  const presentation = await presentationService.getPresentation(
    req.user.id,
    req.params.presentationId,
  );
  res.status(200).json({ success: true, data: { presentation } });
});

export const pictureCatalog = asyncHandler(async (req, res) => {
  const data = await presentationService.workspacePictureCatalog(req.user.id, req.params.presentationId);
  res.set('Cache-Control', 'private, no-store').json({ success: true, data });
});

export const picture = asyncHandler(async (req, res) => {
  const { fileId, id, revision, size } = req.params;
  const ref = pictureRefSchema.safeParse({ fileId, id, revision: /^\d+$/.test(revision) ? Number(revision) : null });
  if (!ref.success || !['preview', 'thumbnail'].includes(size)) throw ApiError.notFound('Image revision unavailable.');
  const { bytes, contentType } = await presentationService.workspacePicture(req.user.id, req.params.presentationId, ref.data, size);
  res.set({ 'Cache-Control': 'private, no-store', 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff' }).send(bytes);
});

export const recommendDesign = asyncHandler(async (req, res) => {
  const data = await requestDesign(req.user.id, req.params.presentationId, req.body);
  res.status(data.deduplicated ? 200 : 202).json({ success: true, data });
});
export const designRecommendation = asyncHandler(async (req, res) => {
  const data = await getDesign(req.user.id, req.params.presentationId, { preview: req.query.preview === '1' });
  res.set('Cache-Control', 'private, no-store').json({ success: true, data });
});
export const designLayouts = asyncHandler(async (req, res) => {
  const data = await getDesignLayouts(req.user.id, req.params.presentationId, req.validatedQuery);
  res.set('Cache-Control', 'private, no-store').json({ success: true, data });
});
export const acceptDesignRecommendation = asyncHandler(async (req, res) => {
  const data = await acceptDesign(req.user.id, req.params.presentationId, req.params.designId, req.body);
  res.json({ success: true, data });
});
export const rejectDesignRecommendation = asyncHandler(async (req, res) => {
  const data = await rejectDesign(req.user.id, req.params.presentationId, req.params.designId, req.body);
  res.json({ success: true, data });
});

/** POST /api/presentations/:presentationId/regenerate → 202 */
export const regenerate = asyncHandler(async (req, res) => {
  const presentation = await presentationService.regeneratePlan(
    req.user.id,
    req.params.presentationId,
    req.body,
  );
  res.status(202).json({ success: true, data: { presentation } });
});

/** PATCH /api/presentations/:presentationId */
export const update = asyncHandler(async (req, res) => {
  const presentation = await presentationService.updatePresentation(
    req.user.id,
    req.params.presentationId,
    req.body,
  );
  res.status(200).json({ success: true, data: { presentation } });
});

/** DELETE /api/presentations/:presentationId */
export const remove = asyncHandler(async (req, res) => {
  const result = await presentationService.deletePresentation(
    req.user.id,
    req.params.presentationId,
  );
  res.status(200).json({ success: true, data: result });
});

/**
 * POST /api/presentations/:presentationId/generate → 202
 * Starts a background render; poll GET .../status until it settles.
 */
export const generate = asyncHandler(async (req, res) => {
  const presentation = await presentationService.generatePresentation(
    req.user.id,
    req.params.presentationId,
    req.body,
  );
  res.status(202).json({ success: true, data: { presentation } });
});

/** GET /api/presentations/:presentationId/status → 200 */
export const status = asyncHandler(async (req, res) => {
  const status = await presentationService.getGenerationStatus(
    req.user.id,
    req.params.presentationId,
  );
  res.status(200).json({ success: true, data: { status } });
});

/**
 * GET /api/presentations/:presentationId/download → 200
 * Streams the validated PPTX to its owner with an attachment header.
 * Never exposes the storage path — the file is read server-side only.
 */
export const download = asyncHandler(async (req, res) => {
  const requested = req.query.planVersion;
  const jobId = req.query.jobId;
  const version = requested === undefined ? undefined : Number(requested);
  if (requested !== undefined && (typeof requested !== 'string' || !/^\d+$/.test(requested) || !planVersionSchema.safeParse(version).success)) {
    throw ApiError.badRequest('Invalid presentation version.');
  }
  if (jobId !== undefined && !exportJobIdSchema.safeParse(jobId).success) throw ApiError.badRequest('Invalid PowerPoint job ID.');
  const { buffer, fileName, size } = await presentationService.downloadGeneratedFile(
    req.user.id,
    req.params.presentationId,
    version,
    jobId,
  );
  res.status(200);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', String(size));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(buffer);
});

/** DELETE /api/presentations/:presentationId/generated-file → 200 */
export const removeGeneratedFile = asyncHandler(async (req, res) => {
  const presentation = await presentationService.deleteGeneratedFile(
    req.user.id,
    req.params.presentationId,
  );
  res.status(200).json({ success: true, data: { presentation } });
});

export const slideAssets = asyncHandler(async (req, res) => {
  const asset = await presentationService.workspaceSlideAssets(req.user.id, req.params.presentationId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { asset } });
});

export const reviseSlide = asyncHandler(async (req, res) => {
  const cancel = new AbortController();
  const onClose = () => cancel.abort();
  res.once('close', onClose);
  try {
    const signal = AbortSignal.any([cancel.signal, AbortSignal.timeout(120_000)]);
    const suggestion = await presentationService.regenerateSingleSlide(
      req.user.id, req.params.presentationId, req.params.slideNumber, req.body, signal,
    );
    if (!res.destroyed) res.json({ success: true, data: suggestion });
  } finally {
    res.off('close', onClose);
  }
});

/**
 * POST /api/presentations/:presentationId/quality/analyze → 200 | 202
 * 200 when a current report already exists; 202 when a job was queued or is
 * already running for this identity (deduplicated).
 */
export const qualityAnalyze = asyncHandler(async (req, res) => {
  const quality = await qualityService.requestQualityAnalysis(req.user.id, req.params.presentationId);
  res.status(quality.status === 'current' ? 200 : 202).json({ success: true, data: { quality } });
});

/** GET /api/presentations/:presentationId/quality → 200 (state + report when current) */
export const quality = asyncHandler(async (req, res) => {
  const quality = await qualityService.getQualityState(req.user.id, req.params.presentationId, { includeReport: true });
  res.status(200).json({ success: true, data: { quality } });
});

/** GET /api/presentations/:presentationId/quality/status → 200 (cheap poll, no report payload) */
export const qualityStatus = asyncHandler(async (req, res) => {
  const quality = await qualityService.getQualityState(req.user.id, req.params.presentationId, { includeReport: false });
  res.status(200).json({ success: true, data: { quality } });
});

export const qualityFixPreview = asyncHandler(async (req, res) => {
  const preview = await previewQualityFixes(req.user.id, req.params.presentationId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { preview } });
});

export const qualityFixApply = asyncHandler(async (req, res) => {
  const data = await applyQualityFixes(req.user.id, req.params.presentationId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data });
});

export const critiqueRequest = asyncHandler(async (req, res) => {
  const critique = await requestCritique(req.user.id, req.params.presentationId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(critique.status === 'current' ? 200 : 202).json({ success: true, data: { critique } });
});

export function critiqueRead({ includeReport }) {
  return asyncHandler(async (req, res) => {
    const critique = await getCritiqueState(req.user.id, req.params.presentationId, { includeReport });
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ success: true, data: { critique } });
  });
}

export const refinementRequest = asyncHandler(async (req, res) => {
  const refinement = await requestRefinement(req.user.id, req.params.presentationId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(refinement.latest.status === 'ready' ? 200 : 202).json({ success: true, data: { refinement } });
});

export function refinementRead({ includeProposal = true } = {}) {
  return asyncHandler(async (req, res) => {
    const refinement = await getRefinement(req.user.id, req.params.presentationId, req.params.proposalId, { includeProposal });
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ success: true, data: { refinement } });
  });
}

export const refinementApply = asyncHandler(async (req, res) => {
  const data = await applyRefinement(req.user.id, req.params.presentationId, req.params.proposalId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data });
});

export const refinementReject = asyncHandler(async (req, res) => {
  const refinement = await rejectRefinement(req.user.id, req.params.presentationId, req.params.proposalId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { refinement } });
});

export const versions = asyncHandler(async (req, res) => {
  const data = await listVersions(req.user.id, req.params.presentationId, req.validatedQuery);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data });
});

export const versionCreate = asyncHandler(async (req, res) => {
  const data = await createVersion(req.user.id, req.params.presentationId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(data.deduplicated ? 200 : 201).json({ success: true, data });
});

export const versionDetails = asyncHandler(async (req, res) => {
  const data = await getVersion(req.user.id, req.params.presentationId, req.params.versionId);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data });
});

export const versionAssets = asyncHandler(async (req, res) => {
  const asset = await getVersionAsset(req.user.id, req.params.presentationId, req.params.versionId, req.params.slideNumber);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { asset } });
});

export const versionRestore = asyncHandler(async (req, res) => {
  const data = await restoreVersion(req.user.id, req.params.presentationId, req.params.versionId, req.body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data });
});

export const exportReview = asyncHandler(async (req, res) => {
  const { id: userId } = req.user;
  const { presentationId } = req.params;
  const [status, quality, critique, refinement] = await Promise.all([
    presentationService.getGenerationStatus(userId, presentationId),
    qualityService.getQualityState(userId, presentationId),
    getCritiqueState(userId, presentationId, { includeReport: false }),
    getRefinement(userId, presentationId, null, { includeProposal: false, includeEligibility: false }),
  ]);
  if ([quality.presentationVersion, critique.presentationVersion, refinement.presentationVersion].some((value) => value !== status.planVersion)) {
    throw ApiError.conflict('The export review changed. Refresh and try again.');
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: { exportReview: {
    planVersion: status.planVersion, generatedPlanVersion: status.generatedPlanVersion, hasFile: status.hasFile, stale: status.stale,
    artifactId: status.artifact?.artifactId ?? null,
    qualityStatus: quality.status, unresolved: quality.status === 'current' ? quality.report?.summary.total ?? null : null,
    critiqueStatus: critique.status, refinementStatus: refinement.latest?.status ?? 'none',
  } } });
});
