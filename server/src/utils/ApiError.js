/**
 * Operational error type used across the API.
 *
 * Anything thrown as an ApiError is considered intentional: it is rendered
 * to the client as-is. Everything else is logged in full and replaced with a
 * generic message before it reaches a response.
 */
export default class ApiError extends Error {
  constructor(statusCode, message, code = 'ERROR', details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message = 'Invalid request', details) {
    return new ApiError(400, message, 'BAD_REQUEST', details);
  }

  static validation(message = 'Some fields are invalid', details) {
    return new ApiError(400, message, 'VALIDATION_ERROR', details);
  }

  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, message, 'UNAUTHORIZED');
  }

  static forbidden(message = 'You do not have access to this resource') {
    return new ApiError(403, message, 'FORBIDDEN');
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message, 'NOT_FOUND');
  }

  static conflict(message = 'This record already exists') {
    return new ApiError(409, message, 'CONFLICT');
  }

  static payloadTooLarge(message = 'The uploaded file is too large.') {
    return new ApiError(413, message, 'PAYLOAD_TOO_LARGE');
  }

  static unsupportedMedia(message = 'This file type is not supported.') {
    return new ApiError(415, message, 'UNSUPPORTED_MEDIA_TYPE');
  }

  static unprocessable(message = 'The file could not be processed.') {
    return new ApiError(422, message, 'UNPROCESSABLE_ENTITY');
  }

  static tooManyRequests(message = 'Too many requests. Please wait a moment and try again.') {
    return new ApiError(429, message, 'RATE_LIMITED');
  }

  static internal(message = 'Something went wrong on our end. Please try again.') {
    return new ApiError(500, message, 'INTERNAL_ERROR');
  }

  static serviceUnavailable(message = 'Service temporarily unavailable. Please try again shortly.') {
    return new ApiError(503, message, 'SERVICE_UNAVAILABLE');
  }
}
