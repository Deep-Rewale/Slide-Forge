import { Router } from 'express';
import * as healthController from '../controllers/healthController.js';

const router = Router();

router.get('/', healthController.getHealth);
router.get('/live', healthController.live);
router.get('/ready', healthController.ready);

export default router;
