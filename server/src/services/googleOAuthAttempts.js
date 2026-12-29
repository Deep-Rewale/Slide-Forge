import { createHash, randomBytes } from 'node:crypto';
import env from '../config/env.js';
import { isDatabaseReady } from '../config/db.js';
import GoogleOAuthAttempt from '../models/GoogleOAuthAttempt.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';

const attemptLifetime = 10 * 60_000;
const processingLifetime = 60_000;
const confirmationLifetime = 5 * 60_000;
const cookieName = env.googleOAuth.secure ? '__Host-slideforge_google_flow' : 'slideforge_google_flow';
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax', secure: env.googleOAuth.secure };

export const oauthRandomValue = () => randomBytes(32).toString('base64url');
export const oauthDigest = (value) => createHash('sha256').update(value).digest('base64url');
export const oauthRandomPattern = /^[A-Za-z0-9_-]{43}$/;

export function googleBrowserBinding(req) {
  const value = req.cookies?.[cookieName];
  return typeof value === 'string' && oauthRandomPattern.test(value) ? value : null;
}

export function setGoogleBrowserCookie(res, binding) {
  res.cookie(cookieName, binding, { ...cookieOptions, maxAge: attemptLifetime });
}

export async function startGoogleAttempt(binding, { state, nonce, codeVerifier, intent, returnTo, link }) {
  const now = Date.now();
  const id = oauthDigest(binding);
  // A new start supersedes a pending attempt in the same browser. An attempt
  // already claimed by a callback cannot be replaced while it can still finish.
  try {
    await GoogleOAuthAttempt.replaceOne({
      _id: id, $or: [{ status: 'pending' }, { expiresAt: { $lte: new Date(now) } }],
    }, {
      _id: id, stateDigest: oauthDigest(state), nonceDigest: oauthDigest(nonce), codeVerifier,
      intent, returnTo, status: 'pending', expiresAt: new Date(now + attemptLifetime),
      ...(link && { link }),
    }, { upsert: true, runValidators: true });
  } catch (error) {
    if (error?.code === 11000) throw ApiError.conflict('A Google sign-in is already being processed.');
    throw error;
  }
}

const linkOwner = ({ userId, sessionDigest }) => ({ 'link.userId': userId, 'link.sessionDigest': sessionDigest });

export function claimGoogleAttempt(binding, state, session) {
  const now = Date.now();
  return GoogleOAuthAttempt.findOneAndUpdate({
    _id: oauthDigest(binding), stateDigest: oauthDigest(state), status: 'pending',
    expiresAt: { $gt: new Date(now) },
    $or: [{ intent: { $in: ['login', 'register'] } }, ...(session ? [{ intent: 'link', ...linkOwner(session) }] : [])],
  }, {
    $set: { status: 'processing', expiresAt: new Date(now + processingLifetime) },
    $unset: { nonceDigest: '', codeVerifier: '' },
  }, { returnDocument: 'before' }).lean();
}

function claimedAttempt(attempt, status = 'processing') {
  return { _id: attempt._id, stateDigest: attempt.stateDigest, status };
}

export function isGoogleAttemptCurrent(attempt) {
  return GoogleOAuthAttempt.exists({ ...claimedAttempt(attempt), expiresAt: { $gt: new Date() } });
}

export async function finishGoogleAttempt(attempt) {
  const result = await GoogleOAuthAttempt.updateOne({
    ...claimedAttempt(attempt), expiresAt: { $gt: new Date() },
  }, { $set: { status: 'complete', expiresAt: new Date(Date.now() + attemptLifetime) } });
  return result.modifiedCount === 1;
}

export async function prepareGoogleLinkConfirmation(attempt, { sub, email }, session) {
  const now = new Date();
  const result = await GoogleOAuthAttempt.updateOne({
    ...claimedAttempt(attempt), intent: 'link', ...linkOwner(session), expiresAt: { $gt: now },
  }, { $set: { status: 'link-ready', 'link.subject': sub, 'link.email': email, 'link.verifiedAt': now,
    expiresAt: new Date(Math.min(now.valueOf() + confirmationLifetime, session.expiresAt.valueOf())) } });
  return result.modifiedCount === 1;
}

export function readGoogleLinkConfirmation(binding, session) {
  if (!binding) return null;
  return GoogleOAuthAttempt.findOne({
    _id: oauthDigest(binding), intent: 'link', status: 'link-ready', ...linkOwner(session),
    expiresAt: { $gt: new Date() },
  }).select('stateDigest link.email').lean();
}

// The HTTP precondition identifies the exact confirmation displayed to the
// user. It does not grant access to the confirmation or reveal its identity.
export const googleConfirmationTag = ({ _id, stateDigest }) => `"${oauthDigest(`google-link:${_id}:${stateDigest}`)}"`;

export function claimGoogleLinkConfirmation(pending, session) {
  const now = Date.now();
  return GoogleOAuthAttempt.findOneAndUpdate({
    ...claimedAttempt(pending, 'link-ready'), intent: 'link', ...linkOwner(session), expiresAt: { $gt: new Date(now) },
  }, {
    $set: { status: 'link-confirming', expiresAt: new Date(now + processingLifetime) },
    $unset: { 'link.subject': '', 'link.email': '', 'link.verifiedAt': '' },
  }, { returnDocument: 'before' }).lean();
}

export async function discardGoogleAttempt(attempt, requestId, status = 'processing') {
  try {
    await GoogleOAuthAttempt.deleteOne(claimedAttempt(attempt, status));
  } catch {
    logger.warn('auth.google.attempt_cleanup_failed', { requestId });
  }
}

// Password authentication and sign-out take precedence over a pending Google
// flow. Linking authority is revoked separately on the user document.
export async function clearGoogleBrowser(req, res) {
  const binding = googleBrowserBinding(req);
  if (!binding) return;
  res.clearCookie(cookieName, cookieOptions);
  if (!isDatabaseReady()) return;
  try {
    await GoogleOAuthAttempt.deleteOne({ _id: oauthDigest(binding) }).maxTimeMS(2_000);
  } catch {
    logger.warn('auth.google.attempt_cleanup_failed', { requestId: req.id });
  }
}
