import asyncHandler from '../utils/asyncHandler.js';
import sanitizeUser from '../utils/sanitizeUser.js';
import * as authService from '../services/authService.js';
import { setAuthCookie, clearAuthCookie } from '../services/tokenService.js';
import { clearGoogleBrowser } from '../services/googleOAuthAttempts.js';
import { revokePasswordLinkSession } from '../services/googleLinkSession.js';

export const register = asyncHandler(async (req, res) => {
  // Don't create a second account if we cannot close an incoming linking session.
  await revokePasswordLinkSession(req);
  const { user, token } = await authService.register(req.body);
  await clearGoogleBrowser(req, res);
  setAuthCookie(res, token);
  res.status(201).json({ success: true, data: { user } });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.login(req.body);
  await revokePasswordLinkSession(req);
  await clearGoogleBrowser(req, res);
  setAuthCookie(res, token);
  res.status(200).json({ success: true, data: { user } });
});

/** Idempotent: clearing a non-existent session is still a success. */
export const logout = asyncHandler(async (req, res) => {
  await revokePasswordLinkSession(req);
  clearAuthCookie(res);
  await clearGoogleBrowser(req, res);
  res.status(200).json({ success: true, data: { message: 'Signed out.' } });
});

/** Current session — `authenticate` has already resolved `req.user`. */
export const me = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: sanitizeUser(req.user) } });
});
