/**
 * Minimal leveled logger.
 *
 * Kept dependency-free on purpose: the API only needs consistent, timestamped
 * output and a single place to change logging behavior later (e.g. pino).
 */

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

const configuredLevel = (process.env.LOG_LEVEL || 'info').toLowerCase();
const threshold = LEVELS[configuredLevel] ?? LEVELS.info;

function timestamp() {
  return new Date().toISOString();
}

function write(level, args) {
  if (LEVELS[level] > threshold) return;
  const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : level === 'debug' ? 'debug' : 'log';
  const [message, details] = args;
  console[method](JSON.stringify({
    timestamp: timestamp(),
    level,
    message,
    details: details instanceof Error ? { type: details.name } : details,
  }));
}

const logger = {
  error: (...args) => write('error', args),
  warn: (...args) => write('warn', args),
  info: (...args) => write('info', args),
  debug: (...args) => write('debug', args),
};

export default logger;
