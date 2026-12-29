import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import * as googleAuthController from '../controllers/googleAuthController.js';
import authenticate from '../middleware/authenticate.js';
import requireDatabase from '../middleware/requireDatabase.js';
import validate from '../middleware/validate.js';
import ApiError from '../utils/ApiError.js';
import { authRateLimiter, googleAuthRateLimiter, googleLinkConfirmRateLimiter } from '../middleware/rateLimiters.js';
import { registerSchema, loginSchema, googleStartSchema, googleLinkStartSchema,
  googleLinkConfirmSchema } from '../validators/authSchemas.js';

const router = Router();

function authenticateGoogleLink(req, res, next) {
  return authenticate(req, res, (error) =>
    next(error && !(error instanceof ApiError) ? ApiError.serviceUnavailable('The account is temporarily unavailable.') : error));
}

router.post('/register', authRateLimiter, validate(registerSchema), requireDatabase, authController.register);
router.post('/login', authRateLimiter, validate(loginSchema), requireDatabase, authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);
router.get('/capabilities', googleAuthController.capabilities);
router.post('/google/start', googleAuthController.requireGoogleOAuth, googleAuthRateLimiter,
  googleAuthController.requireGoogleJson, validate(googleStartSchema), requireDatabase, googleAuthController.start);
router.get('/google/callback', googleAuthController.requireGoogleOAuth, googleAuthRateLimiter,
  requireDatabase, googleAuthController.callback);
router.post('/google/link/start', googleAuthController.requireGoogleOAuth, googleAuthRateLimiter,
  googleAuthController.requireGoogleJson, authenticateGoogleLink, validate(googleLinkStartSchema),
  googleAuthController.startLink);
router.get('/google/link/status', googleAuthController.requireGoogleOAuth, googleAuthRateLimiter,
  authenticateGoogleLink, googleAuthController.linkStatus);
router.post('/google/link/confirm', googleAuthController.requireGoogleOAuth, googleAuthRateLimiter,
  googleAuthController.requireGoogleJson, authenticateGoogleLink, googleLinkConfirmRateLimiter,
  validate(googleLinkConfirmSchema), googleAuthController.confirmLink);

export default router;
