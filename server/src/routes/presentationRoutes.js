import { Router } from 'express';
import * as presentationController from '../controllers/presentationController.js';
import authenticate from '../middleware/authenticate.js';
import validate from '../middleware/validate.js';
import { generationRateLimiter, planningRateLimiter } from '../middleware/rateLimiters.js';
import {
  presentationIdParamSchema,
  updatePresentationSchema,
  regenerateSchema,
  generateSchema,
} from '../validators/presentationSchemas.js';
import { editorSlideParams, reviseSlideSchema, slideAssetsSchema } from '../validators/planEditingSchemas.js';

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
