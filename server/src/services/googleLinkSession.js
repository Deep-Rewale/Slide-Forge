import env from '../config/env.js';
import { isDatabaseReady } from '../config/db.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { oauthDigest, oauthRandomPattern, oauthRandomValue } from './googleOAuthAttempts.js';
import { signAccessToken, verifyAccessToken } from './tokenService.js';

export async function signPasswordSession(user) {
  // Only the latest password sign-in can link. This slot is never consulted
  // when authenticating ordinary API requests.
  if (env.googleOAuth.enabled) {
    const id = oauthRandomValue();
    try {
      const result = await User.updateOne({ _id: user._id, passwordHash: user.passwordHash, google: null }, {
        $set: { googleLinkSession: { id, passwordDigest: oauthDigest(user.passwordHash) } },
      }, { timestamps: false });
      if (result.matchedCount === 1) return signAccessToken(user, { passwordLinkSessionId: id });
    } catch {
      // Losing the optional linking capability must not stop password sign-in.
      logger.warn('auth.google.link_session_unavailable');
    }
  }
  return signAccessToken(user);
}

export function passwordLinkSession(req) {
  const token = req.cookies?.[env.jwt.cookieName];
  if (!token) return null;
  try {
    const { jti, sub, exp } = verifyAccessToken(token);
    if (typeof jti !== 'string' || !oauthRandomPattern.test(jti)
      || typeof sub !== 'string' || !/^[a-f0-9]{24}$/.test(sub) || !Number.isSafeInteger(exp)) return null;
    return { id: jti, userId: sub, sessionDigest: oauthDigest(token), expiresAt: new Date(exp * 1_000) };
  } catch {
    return null;
  }
}

export async function revokePasswordLinkSession(req) {
  const session = passwordLinkSession(req);
  if (!session) return;
  // Clearing the browser alone would leave a copied JWT usable for linking.
  // Do not acknowledge sign-out or a session switch until the slot is revoked.
  if (!isDatabaseReady()) throw ApiError.serviceUnavailable('Could not end the Google linking session. Try again.');
  try {
    await User.updateOne({ _id: session.userId, 'googleLinkSession.id': session.id },
      { $unset: { googleLinkSession: '' } }, { timestamps: false, maxTimeMS: 2_000 });
  } catch {
    logger.warn('auth.google.link_session_revoke_failed', { requestId: req.id });
    throw ApiError.serviceUnavailable('Could not end the Google linking session. Try again.');
  }
}

export async function readGoogleLinkAccount(userId, session) {
  const user = await User.findById(userId).select('+google +passwordHash +googleLinkSession').lean();
  if (user?.google) return { status: 'linked' };
  if (!user?.passwordHash || !session || session.userId !== userId || user.googleLinkSession?.id !== session.id
    || user.googleLinkSession.passwordDigest !== oauthDigest(user.passwordHash)) return { status: 'sign_in_required' };
  return { status: 'eligible', user };
}
