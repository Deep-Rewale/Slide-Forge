import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

const AUDIENCE = 'slideforge-web';
const ISSUER = 'slideforge-api';

/** Sign an access token carrying only the identity needed for auth checks. */
export function signAccessToken(user, { passwordLinkSessionId } = {}) {
  return jwt.sign({ role: user.role }, env.jwt.secret, {
    subject: String(user.id ?? user._id),
    expiresIn: env.jwt.expiresIn,
    issuer: ISSUER,
    audience: AUDIENCE,
    ...(passwordLinkSessionId && { jwtid: passwordLinkSessionId }),
  });
}

/** Verify a token, converting JWT failures into 401 ApiErrors. */
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Your session has expired. Please sign in again.');
    }
    throw ApiError.unauthorized('Your session is invalid. Please sign in again.');
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.jwt.cookieSecure,
    sameSite: env.jwt.sameSite,
    path: '/',
    maxAge: env.jwt.maxAgeMs,
  };
}

/** Attach the JWT as an HTTP-only cookie — the token never reaches JS. */
export function setAuthCookie(res, token) {
  res.cookie(env.jwt.cookieName, token, cookieOptions());
}

export function clearAuthCookie(res) {
  const { maxAge, ...options } = cookieOptions();
  res.clearCookie(env.jwt.cookieName, options);
}
