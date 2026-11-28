import asyncHandler from '../utils/asyncHandler.js';
import * as presentationService from '../services/presentationService.js';
import ApiError from '../utils/ApiError.js';
import { planVersionSchema } from '../validators/planEditingSchemas.js';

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
  const version = requested === undefined ? undefined : Number(requested);
  if (requested !== undefined && (typeof requested !== 'string' || !/^\d+$/.test(requested) || !planVersionSchema.safeParse(version).success)) {
    throw ApiError.badRequest('Invalid presentation version.');
  }
  const { buffer, fileName, size } = await presentationService.downloadGeneratedFile(
    req.user.id,
    req.params.presentationId,
    version,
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
