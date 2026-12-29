import { Router } from 'express';
import { z } from 'zod';
import * as presentationController from '../controllers/presentationController.js';
import authenticate from '../middleware/authenticate.js';
import validate from '../middleware/validate.js';
import { critiqueRateLimiter, designRateLimiter, generationRateLimiter, manualDesignRateLimiter, planningRateLimiter, refinementRateLimiter, versionRateLimiter } from '../middleware/rateLimiters.js';
import {
  presentationIdParamSchema,
  updatePresentationSchema,
  regenerateSchema,
  generateSchema,
} from '../validators/presentationSchemas.js';
import { editorSlideParams, reviseSlideSchema, slideAssetsSchema } from '../validators/planEditingSchemas.js';
import { applyQualityFixesSchema, previewQualityFixesSchema } from '../validators/qualityFixSchemas.js';
import { requestCritiqueSchema } from '../validators/critiqueSchemas.js';
import { applyRefinementSchema, refinementParamsSchema, rejectRefinementSchema, requestRefinementSchema } from '../validators/refinementSchemas.js';
import { createVersionSchema, restoreVersionSchema, versionAssetParamsSchema, versionListSchema, versionParamsSchema } from '../validators/versionSchemas.js';
import { designDecisionSchema, designLayoutQuerySchema, reviewDesignRequestSchema } from '../services/presentation/designIntelligence/contract.js';

const router = Router();

// Every presentation route requires a valid session; ownership is enforced
// in the service layer, which answers 404 for anything the caller does not
// own (never 403).
router.use(authenticate);

router.get(
  '/:presentationId',
  validate(presentationIdParamSchema, 'params'),
  presentationController.get,
);
router.get('/:presentationId/pictures', validate(presentationIdParamSchema, 'params'), presentationController.pictureCatalog);
router.get('/:presentationId/pictures/:fileId/:id/:revision/:size', presentationController.picture);
const designParams = validate(presentationIdParamSchema.extend({ designId: z.uuid() }), 'params');
router.get('/:presentationId/design-recommendation', validate(presentationIdParamSchema, 'params'), presentationController.designRecommendation);
router.get('/:presentationId/design-layouts', validate(presentationIdParamSchema, 'params'),
  validate(designLayoutQuerySchema, 'query'), manualDesignRateLimiter, presentationController.designLayouts);
router.post('/:presentationId/design-recommendation', validate(presentationIdParamSchema, 'params'),
  validate(reviewDesignRequestSchema), designRateLimiter, manualDesignRateLimiter, presentationController.recommendDesign);
router.post('/:presentationId/design-recommendation/:designId/accept', designParams,
  validate(designDecisionSchema), presentationController.acceptDesignRecommendation);
router.post('/:presentationId/design-recommendation/:designId/reject', designParams,
  validate(designDecisionSchema), presentationController.rejectDesignRecommendation);
router.post(
  '/:presentationId/regenerate',
  planningRateLimiter,
  validate(presentationIdParamSchema, 'params'),
  validate(regenerateSchema),
  presentationController.regenerate,
);
// Phase 4: PPTX generation lifecycle (render → status → download → delete).
router.post(
  '/:presentationId/generate',
  generationRateLimiter,
  validate(presentationIdParamSchema, 'params'),
  validate(generateSchema),
  presentationController.generate,
);
router.post(
  '/:presentationId/slide-assets',
  validate(presentationIdParamSchema, 'params'),
  validate(slideAssetsSchema),
  presentationController.slideAssets,
);
router.post(
  '/:presentationId/slides/:slideNumber/regenerate',
  planningRateLimiter,
  validate(editorSlideParams, 'params'),
  validate(reviseSlideSchema),
  presentationController.reviseSlide,
);
router.get(
  '/:presentationId/status',
  validate(presentationIdParamSchema, 'params'),
  presentationController.status,
);
router.get('/:presentationId/export-review', validate(presentationIdParamSchema, 'params'), presentationController.exportReview);
router.get('/:presentationId/versions', validate(presentationIdParamSchema, 'params'), validate(versionListSchema, 'query'), presentationController.versions);
router.post('/:presentationId/versions', validate(presentationIdParamSchema, 'params'), validate(createVersionSchema),
  versionRateLimiter, presentationController.versionCreate);
router.get('/:presentationId/versions/:versionId', validate(versionParamsSchema, 'params'), presentationController.versionDetails);
router.get('/:presentationId/versions/:versionId/slides/:slideNumber/asset', validate(versionAssetParamsSchema, 'params'), presentationController.versionAssets);
router.post('/:presentationId/versions/:versionId/restore', validate(versionParamsSchema, 'params'), validate(restoreVersionSchema),
  versionRateLimiter, presentationController.versionRestore);
// Phase 7 Stage C: deterministic quality analysis (background job) + report.
// GET /quality doubles as the job-status poll; /quality/status is the same
// state without the report payload for cheap polling while queued/processing.
router.post(
  '/:presentationId/quality/analyze',
  validate(presentationIdParamSchema, 'params'),
  presentationController.qualityAnalyze,
);
router.get(
  '/:presentationId/quality',
  validate(presentationIdParamSchema, 'params'),
  presentationController.quality,
);
router.get(
  '/:presentationId/quality/status',
  validate(presentationIdParamSchema, 'params'),
  presentationController.qualityStatus,
);
router.post(
  '/:presentationId/quality/fixes/preview',
  validate(presentationIdParamSchema, 'params'),
  validate(previewQualityFixesSchema),
  presentationController.qualityFixPreview,
);
router.post(
  '/:presentationId/quality/fixes/apply',
  validate(presentationIdParamSchema, 'params'),
  validate(applyQualityFixesSchema),
  presentationController.qualityFixApply,
);
router.post(
  '/:presentationId/quality/critique',
  validate(presentationIdParamSchema, 'params'),
  validate(requestCritiqueSchema),
  critiqueRateLimiter,
  presentationController.critiqueRequest,
);
router.get(
  '/:presentationId/quality/critique',
  validate(presentationIdParamSchema, 'params'),
  presentationController.critiqueRead({ includeReport: true }),
);
router.get(
  '/:presentationId/quality/critique/status',
  validate(presentationIdParamSchema, 'params'),
  presentationController.critiqueRead({ includeReport: false }),
);
router.post(
  '/:presentationId/quality/refinements',
  validate(presentationIdParamSchema, 'params'),
  validate(requestRefinementSchema),
  refinementRateLimiter,
  presentationController.refinementRequest,
);
router.get(
  '/:presentationId/quality/refinements',
  validate(presentationIdParamSchema, 'params'),
  presentationController.refinementRead(),
);
router.get(
  '/:presentationId/quality/refinements/:proposalId',
  validate(refinementParamsSchema, 'params'),
  presentationController.refinementRead(),
);
router.get(
  '/:presentationId/quality/refinements/:proposalId/status',
  validate(refinementParamsSchema, 'params'),
  presentationController.refinementRead({ includeProposal: false }),
);
router.post(
  '/:presentationId/quality/refinements/:proposalId/apply',
  validate(refinementParamsSchema, 'params'),
  validate(applyRefinementSchema),
  presentationController.refinementApply,
);
router.post(
  '/:presentationId/quality/refinements/:proposalId/reject',
  validate(refinementParamsSchema, 'params'),
  validate(rejectRefinementSchema),
  presentationController.refinementReject,
);
router.get(
  '/:presentationId/download',
  validate(presentationIdParamSchema, 'params'),
  presentationController.download,
);
router.delete(
  '/:presentationId/generated-file',
  validate(presentationIdParamSchema, 'params'),
  presentationController.removeGeneratedFile,
);
router.patch(
  '/:presentationId',
  validate(presentationIdParamSchema, 'params'),
  validate(updatePresentationSchema),
  presentationController.update,
);
router.delete(
  '/:presentationId',
  validate(presentationIdParamSchema, 'params'),
  presentationController.remove,
);

export default router;
