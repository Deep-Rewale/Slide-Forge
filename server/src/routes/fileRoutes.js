import { Router } from 'express';
import * as fileController from '../controllers/fileController.js';
import authenticate from '../middleware/authenticate.js';
import validate from '../middleware/validate.js';
import { fileIdParamSchema } from '../validators/fileSchemas.js';

const router = Router();

// Every file route requires a valid session; ownership is enforced in the
// service layer, which answers 404 for anything the caller does not own.
router.use(authenticate);

router.get('/:fileId', validate(fileIdParamSchema, 'params'), fileController.get);
router.get('/:fileId/status', validate(fileIdParamSchema, 'params'), fileController.status);
router.get('/:fileId/content', validate(fileIdParamSchema, 'params'), fileController.content);
router.post('/:fileId/reprocess', validate(fileIdParamSchema, 'params'), fileController.reprocess);
router.delete('/:fileId', validate(fileIdParamSchema, 'params'), fileController.remove);

export default router;
