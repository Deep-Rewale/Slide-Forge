import { isDatabaseReady } from '../config/db.js';
import ApiError from '../utils/ApiError.js';

/**
 * Blocks data routes while MongoDB is unavailable so callers get an honest
 * 503 instead of a mongoose buffering error surfacing as a 500.
 */
export default function requireDatabase(req, res, next) {
  if (!isDatabaseReady()) {
    return next(ApiError.serviceUnavailable('The database is temporarily unavailable. Please try again shortly.'));
  }
  return next();
}
