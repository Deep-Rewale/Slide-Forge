/**
 * Wraps an async route handler so rejections reach the central error handler.
 * Express 5 forwards rejected promises too, but keeping this explicit makes
 * the contract obvious and keeps handlers portable across Express versions.
 */
export default function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
