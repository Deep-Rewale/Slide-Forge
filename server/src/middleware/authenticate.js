import env from '../config/env.js';
import { isDatabaseReady } from '../config/db.js';
import ApiError from '../utils/ApiError.js';
import { verifyAccessToken } from '../services/tokenService.js';
import User from '../models/User.js';

/**
 * Authentication guard.
 *
 * Requires a live database connection, verifies the HTTP-only JWT cookie and
 * loads the current user record so authorization always uses fresh data
 * (role changes and deleted accounts take effect immediately).
 */
export default async function authenticate(req, res, next) {
  try {
    // Cheap checks first: an invalid session should read as 401 even when the
    // database is down; only a valid token needs the user lookup.
    const token = req.cookies?.[env.jwt.cookieName];
    if (!token) throw ApiError.unauthorized('Please sign in to continue.');

    const payload = verifyAccessToken(token);

    // Fail fast with 503 rather than letting mongoose buffer or time out.
    if (!isDatabaseReady()) {
      throw ApiError.serviceUnavailable('The database is temporarily unavailable. Please try again shortly.');
    }

    const user = await User.findById(payload.sub).select('-passwordHash').lean();
    if (!user) throw ApiError.unauthorized('This account no longer exists. Please sign in again.');

    // Normalize the identifier so controllers never depend on lean vs hydrated
    // document shapes (`id` is a virtual that lean queries do not include).
    req.user = { ...user, id: String(user._id) };
    return next();
  } catch (error) {
    return next(error);
  }
}
