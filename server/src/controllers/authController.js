import asyncHandler from '../utils/asyncHandler.js';
import sanitizeUser from '../utils/sanitizeUser.js';
import * as authService from '../services/authService.js';
import { setAuthCookie, clearAuthCookie } from '../services/tokenService.js';

export const register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.register(req.body);
  setAuthCookie(res, token);
  res.status(201).json({ success: true, data: { user } });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.login(req.body);
  setAuthCookie(res, token);
  res.status(200).json({ success: true, data: { user } });
});

/** Idempotent: clearing a non-existent session is still a success. */
export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.status(200).json({ success: true, data: { message: 'Signed out.' } });
});

/** Current session — `authenticate` has already resolved `req.user`. */
export const me = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: sanitizeUser(req.user) } });
});
