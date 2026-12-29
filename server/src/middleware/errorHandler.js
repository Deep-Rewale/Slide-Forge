import mongoose from 'mongoose';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';

/** 404 for any request that reached no route. */
export function notFoundHandler(req, res, next) {
  next(ApiError.notFound('Route not found.'));
}

/**
 * Map framework/driver errors onto the API error contract.
 * Returns null when the error is unknown and must be treated as unexpected.
 */
function normalizeError(error) {
  if (error instanceof ApiError) return error;

  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((issue) => ({
      field: issue.path,
      message: issue.message,
    }));
    return ApiError.validation('Some fields are invalid', details);
  }

  if (error instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid value provided for "${error.path}".`);
  }

  if (error?.code === 11000) {
    const field = Object.keys(error.keyValue || {})[0] || 'field';
    return ApiError.conflict(`A record with this ${field} already exists.`);
  }

  if (error?.name === 'MulterError') {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return ApiError.payloadTooLarge('One of the files exceeds the maximum allowed size.');
    }
    const messages = {
      LIMIT_FILE_COUNT: `Too many files in one upload (max ${env.upload.maxFilesPerUpload}).`,
      LIMIT_PART_COUNT: 'The upload contains too many parts.',
      LIMIT_FIELD_COUNT: 'Too many form fields in the upload.',
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field in upload.',
    };
    return ApiError.badRequest(messages[error.code] || 'The upload could not be processed.');
  }

  if (error?.type === 'entity.parse.failed') {
    return ApiError.badRequest('Request body contains malformed JSON.');
  }

  if (error?.type === 'entity.too.large') {
    return ApiError.payloadTooLarge('Request body is too large.');
  }

  return null;
}

function sendError(error, res) {
  const payload = {
    success: false,
    error: { code: error.code, message: error.message },
  };
  if (error.details) payload.error.details = error.details;
  res.status(error.statusCode).json(payload);
}

/**
 * Central error handler. In production, anything that is not an operational
 * ApiError is logged in full and replaced with a generic message so internal
 * details never reach a client.
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const normalized = normalizeError(error);

  if (!normalized) {
    logger.error('http.unhandled_error', { requestId: req.id, type: error?.constructor?.name });
    const message = env.app.isProduction
      ? 'Something went wrong on our end. Please try again.'
      : error?.message || 'Unexpected error';
    return sendError(ApiError.internal(message), res);
  }

  return sendError(normalized, res);
}
