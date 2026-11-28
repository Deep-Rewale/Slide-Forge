import ApiError from '../utils/ApiError.js';

/**
 * Zod request validation.
 *
 * Usage: validate(schema) for the body, validate(schema, 'params') for route
 * params. On success the parsed (and coerced) value replaces the original so
 * downstream code only ever sees validated data.
 *
 * Note: `req.query` is a getter in Express 5, so this middleware only supports
 * `body` and `params`.
 */
export default function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(ApiError.validation('Please correct the highlighted fields', details));
    }
    req[source] = result.data;
    return next();
  };
}
