import env from '../config/env.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import logger from '../utils/logger.js';
import { signAccessToken, setAuthCookie, verifyAccessToken } from '../services/tokenService.js';
import { claimGoogleAttempt, claimGoogleLinkConfirmation, discardGoogleAttempt, finishGoogleAttempt,
  googleBrowserBinding, googleConfirmationTag, isGoogleAttemptCurrent, oauthRandomPattern, oauthRandomValue,
  readGoogleLinkConfirmation, setGoogleBrowserCookie, startGoogleAttempt } from '../services/googleOAuthAttempts.js';
import { googleAuthorizationUrl, verifyGoogleAuthorization } from '../services/googleOAuthProvider.js';
import { findOrRegisterGoogleUser } from '../services/googleUserService.js';
import { passwordLinkSession, readGoogleLinkAccount } from '../services/googleLinkSession.js';
import { linkGoogleAccount, linkStateError, prepareVerifiedGoogleLink } from '../services/googleAccountLinking.js';

const { googleOAuth } = env;
const workspacePath = /^\/(?:dashboard|(?:projects|presentations)\/[0-9a-fA-F]{24})$/;
const destination = (path) => typeof path === 'string' && workspacePath.test(path) ? path : '/dashboard';

export function capabilities(req, res) {
  res.json({ success: true, data: {
    googleLogin: googleOAuth.enabled,
    googleRegistration: googleOAuth.enabled && googleOAuth.allowNewUsers,
  } });
}

export function requireGoogleOAuth(req, res, next) {
  res.set('Referrer-Policy', 'no-referrer');
  if (!googleOAuth.enabled) return next(ApiError.notFound('Route not found.'));
  return next();
}

export function requireGoogleJson(req, res, next) {
  if (req.get('Origin') !== googleOAuth.origin) return next(ApiError.forbidden('Request origin is not allowed.'));
  if (!req.is('application/json')) return next(ApiError.unsupportedMedia('Google OAuth requires a JSON request.'));
  return next();
}

async function hasActiveSession(req) {
  const token = req.cookies?.[env.jwt.cookieName];
  if (!token) return false;
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return false;
  }
  return Boolean(await User.exists({ _id: payload.sub }));
}

async function beginGoogleAuthorization(req, res, { intent, returnTo, link }) {
  const binding = googleBrowserBinding(req) ?? oauthRandomValue();
  const state = oauthRandomValue();
  const nonce = oauthRandomValue();
  const codeVerifier = oauthRandomValue();
  const authorizationUrl = googleAuthorizationUrl({ state, nonce, codeVerifier });
  await startGoogleAttempt(binding, { state, nonce, codeVerifier, intent, returnTo: destination(returnTo), link });
  setGoogleBrowserCookie(res, binding);
  res.json({ success: true, data: { authorizationUrl } });
}

export const start = asyncHandler(async (req, res) => {
  const { intent, returnTo } = req.body;
  if (intent === 'register' && !googleOAuth.allowNewUsers) {
    throw ApiError.forbidden('New registrations with Google are not available.');
  }

  try {
    if (await hasActiveSession(req)) throw ApiError.conflict('Sign out before starting another sign-in.');
    await beginGoogleAuthorization(req, res, { intent, returnTo });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.warn('auth.google.start_failed', { requestId: req.id });
    throw ApiError.serviceUnavailable('Google sign-in is temporarily unavailable.');
  }
});

function linkHandler(handler) {
  return asyncHandler(async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      logger.warn('auth.google.link_failed', { requestId: req.id });
      throw ApiError.serviceUnavailable('Google account linking is temporarily unavailable.');
    }
  });
}

async function linkContext(req) {
  const session = passwordLinkSession(req);
  const account = await readGoogleLinkAccount(req.user.id, session);
  return { account, session };
}

function requireLinkEligibility({ status }) {
  if (status === 'linked') throw ApiError.conflict('A Google identity is already linked.');
  if (status !== 'eligible') throw ApiError.forbidden('Sign in again with your current SlideForge password to link Google.');
}

export const startLink = linkHandler(async (req, res) => {
  const { account, session } = await linkContext(req);
  requireLinkEligibility(account);
  const { userId, sessionDigest } = session;
  await beginGoogleAuthorization(req, res, { intent: 'link', link: { userId, sessionDigest } });
});

export const linkStatus = linkHandler(async (req, res) => {
  const origin = req.get('Origin');
  if (origin ? origin !== googleOAuth.origin : ['same-site', 'cross-site'].includes(req.get('Sec-Fetch-Site'))) {
    throw ApiError.forbidden('Request origin is not allowed.');
  }
  const { account, session } = await linkContext(req);
  let { status } = account;
  let email;
  if (status === 'eligible') {
    const pending = await readGoogleLinkConfirmation(googleBrowserBinding(req), session);
    if (pending?.link?.email && pending.link.email === account.user.email) {
      status = 'pending';
      email = pending.link.email;
      // The precondition is required at confirmation so a stale tab cannot
      // approve a newer identity after the previous attempt has expired.
      res.set('ETag', googleConfirmationTag(pending));
    }
  }
  res.json({ success: true, data: { status, ...(email && { email }) } });
});

export const confirmLink = linkHandler(async (req, res) => {
  const tag = req.get('If-Match');
  if (!tag) throw new ApiError(428, 'Review the pending Google confirmation first.', 'PRECONDITION_REQUIRED');
  const { account, session } = await linkContext(req);
  requireLinkEligibility(account);
  const pending = await readGoogleLinkConfirmation(googleBrowserBinding(req), session);
  if (!pending) throw ApiError.conflict('There is no pending Google confirmation. Start linking again.');
  if (tag !== googleConfirmationTag(pending)) {
    throw new ApiError(412, 'The Google confirmation changed. Review it again.', 'PRECONDITION_FAILED');
  }
  const confirmation = await claimGoogleLinkConfirmation(pending, session);
  if (!confirmation) throw ApiError.conflict('This Google confirmation is no longer available.');
  try {
    await linkGoogleAccount(account.user, session, confirmation, req.body.password);
  } finally {
    await discardGoogleAttempt(confirmation, req.id, 'link-confirming');
  }
  res.json({ success: true, data: { status: 'linked' } });
});

function callbackInput({ state, code, error, iss }) {
  if (typeof state !== 'string' || !oauthRandomPattern.test(state)) return null;
  if (iss !== undefined && !['https://accounts.google.com', 'accounts.google.com'].includes(iss)) return null;
  if (code !== undefined && error === undefined && typeof code === 'string' && /^[\x21-\x7E]{1,2048}$/.test(code)) {
    return { state, code };
  }
  if (code === undefined && typeof error === 'string' && /^[a-z_]{1,80}$/.test(error)) return { state, error };
  return null;
}

function rejectCallback(res, reason, intent, returnTo) {
  if (intent === 'link') return res.redirect(303, `/dashboard?googleLink=${reason}`);
  const page = intent === 'register' ? '/register' : '/login';
  const query = new URLSearchParams({ google: reason });
  const path = destination(returnTo);
  if (path !== '/dashboard') query.set('returnTo', path);
  return res.redirect(303, `${page}?${query}`);
}

async function resolveCallback(req, response, attempt, session) {
  if (attempt.intent === 'link') {
    const { status } = await readGoogleLinkAccount(session.userId, session);
    if (status !== 'eligible') return { error: linkStateError(status) };
  } else if (await hasActiveSession(req)) {
    return { error: 'active_session' };
  }
  if (response.error) return { error: response.error === 'access_denied' ? 'cancelled' : 'unavailable' };
  const verified = await verifyGoogleAuthorization(response.code, attempt);
  if (verified.error) return verified;
  if (!await isGoogleAttemptCurrent(attempt)) return { error: 'invalid' };
  if (attempt.intent === 'link') return prepareVerifiedGoogleLink(attempt, session, verified.identity);
  return findOrRegisterGoogleUser(verified.identity, attempt.intent);
}

export const callback = asyncHandler(async (req, res) => {
  if (req.method !== 'GET') {
    res.set('Allow', 'GET');
    throw new ApiError(405, 'Google OAuth callbacks require GET.', 'METHOD_NOT_ALLOWED');
  }
  const response = callbackInput(req.query);
  const binding = googleBrowserBinding(req);
  if (!response || !binding) return rejectCallback(res, 'invalid');

  let attempt;
  let completed = false;
  let failure = 'invalid';
  try {
    const session = passwordLinkSession(req);
    attempt = await claimGoogleAttempt(binding, response.state, session);
    if (attempt) {
      const outcome = await resolveCallback(req, response, attempt, session);
      if (outcome.pending) {
        completed = true;
        setGoogleBrowserCookie(res, binding);
        return res.redirect(303, '/dashboard?googleLink=pending');
      } else if (outcome.user) {
        const token = signAccessToken(outcome.user);
        completed = await finishGoogleAttempt(attempt);
        if (completed) {
          setAuthCookie(res, token);
          return res.redirect(303, destination(attempt.returnTo));
        }
      } else {
        failure = outcome.error;
      }
    }
  } catch {
    logger.warn('auth.google.callback_failed', { requestId: req.id });
    failure = 'unavailable';
  } finally {
    if (attempt && !completed) await discardGoogleAttempt(attempt, req.id);
  }
  return rejectCallback(res, failure, attempt?.intent, attempt?.returnTo);
});
