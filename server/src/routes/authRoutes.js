import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import authenticate from '../middleware/authenticate.js';
import requireDatabase from '../middleware/requireDatabase.js';
import validate from '../middleware/validate.js';
import { authRateLimiter } from '../middleware/rateLimiters.js';
import { registerSchema, loginSchema } from '../validators/authSchemas.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), requireDatabase, authController.register);
router.post('/login', authRateLimiter, validate(loginSchema), requireDatabase, authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);

export default router;
