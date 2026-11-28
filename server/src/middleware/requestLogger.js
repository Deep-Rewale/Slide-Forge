import { randomUUID } from 'node:crypto';
import logger from '../utils/logger.js';

/** Compact per-request log line: `2026-11-21 GET /api/projects 14ms 200`. */
export default function requestLogger(req, res, next) {
  const startedAt = process.hrtime.bigint();
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('http.request', {
      requestId: req.id,
      method: req.method,
      route: req.route?.path,
      durationMs: Math.round(durationMs),
      status: res.statusCode,
    });
  });
  next();
}
