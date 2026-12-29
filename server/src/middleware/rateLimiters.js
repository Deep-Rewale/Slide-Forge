import rateLimit from 'express-rate-limit';
import env from '../config/env.js';

function buildHandler(code, message) {
  return (req, res) => {
    res.status(429).json({
      success: false,
      error: { code, message },
    });
  };
}

/** General API ceiling — generous in development, tighter in production. */
export const apiRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: env.security.rateLimits.apiMax,
  skip: (req) => req.method === 'GET' && ['/health/live', '/health/ready'].includes(req.path),
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.'),
});

/** Stricter ceiling for credential endpoints to slow brute-force attempts. */
export const authRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: env.security.rateLimits.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many attempts. Please wait a few minutes and try again.'),
});

export const googleAuthRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: env.security.rateLimits.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many Google sign-in attempts. Please try again in a few minutes.'),
});

export const googleLinkConfirmRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: 5,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many Google linking confirmations. Please try again in a few minutes.'),
});

/**
 * Ceiling for AI planning requests — every accepted request spends provider
 * tokens, so this is the cost-control gate (on top of the per-request file,
 * slide and context caps).
 */
export const planningRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: env.security.rateLimits.planningMax,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many planning requests. Please wait a few minutes and try again.'),
});

export const critiqueRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: Math.min(8, env.security.rateLimits.planningMax),
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many AI review requests. Please wait before trying again.'),
});

export const refinementRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: 6,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many AI refinement requests. Please wait before trying again.'),
});

export const versionRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: 30,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many version changes. Try again shortly.'),
});

export const designRateLimiter = rateLimit({
  windowMs: 10 * 60_000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false,
  skip: (req) => Boolean(req.body.manual),
  keyGenerator: (req) => String(req.user.id),
  handler: buildHandler('RATE_LIMITED', 'Too many design recommendation requests. Please wait before trying again.'),
});

export const manualDesignRateLimiter = rateLimit({
  windowMs: 10 * 60_000, limit: 90, standardHeaders: 'draft-7', legacyHeaders: false,
  skip: (req) => req.method === 'POST' && !req.body.manual,
  keyGenerator: (req) => String(req.user.id),
  handler: buildHandler('RATE_LIMITED', 'Too many design previews. Please wait before trying again.'),
});

/**
 * Ceiling for PPTX generation requests — rendering a deck is CPU-bound
 * (layout + ZIP + validation), so it gets its own budget on top of the
 * general API ceiling.
 */
export const generationRateLimiter = rateLimit({
  windowMs: env.security.rateLimits.windowMs,
  limit: env.security.rateLimits.generationMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('RATE_LIMITED', 'Too many generation requests. Please wait a few minutes and try again.'),
});
