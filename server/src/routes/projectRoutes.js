import { Router } from 'express';
import * as projectController from '../controllers/projectController.js';
import * as fileController from '../controllers/fileController.js';
import * as presentationController from '../controllers/presentationController.js';
import authenticate from '../middleware/authenticate.js';
import receiveUploads from '../middleware/upload.js';
import validate from '../middleware/validate.js';
import { planningRateLimiter } from '../middleware/rateLimiters.js';
import { createProjectSchema, idParamSchema } from '../validators/projectSchemas.js';
import { createPlanSchema } from '../validators/presentationSchemas.js';
import { getProject } from '../services/projectService.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = Router();

// Every project route requires a valid session.
router.use(authenticate);

router.get('/', projectController.list);
router.post('/', validate(createProjectSchema), projectController.create);

// Files are addressed through their project: /projects/:id/files[...].
// Params are validated before the multipart body is read, so a malformed id
// never stages a single byte.
router.get('/:id/files', validate(idParamSchema, 'params'), fileController.list);
router.post(
  '/:id/files/upload',
  validate(idParamSchema, 'params'),
  asyncHandler(async (req, res, next) => {
    await getProject(req.user.id, req.params.id);
    next();
  }),
  receiveUploads,
  fileController.upload,
);

// AI planning: params first (never validate AI work against a malformed
// id), then the cost-control rate limit, then the brief itself.
router.post(
  '/:id/presentation-plan',
  validate(idParamSchema, 'params'),
  planningRateLimiter,
  validate(createPlanSchema),
  presentationController.create,
);

router.get('/:id', validate(idParamSchema, 'params'), projectController.get);
router.delete('/:id', validate(idParamSchema, 'params'), projectController.remove);

export default router;
