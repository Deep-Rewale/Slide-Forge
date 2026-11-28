import mongoose from 'mongoose';
import env from './env.js';
import logger from '../utils/logger.js';

const RETRY_DELAY_MS = 5_000;
const MAX_ATTEMPTS = 5;

let attempts = 0;
let retryTimer = null;

let hasConnectedBefore = false;
let closing = false;
let indexesVerified = false;

export async function verifyDatabaseIndexes() {
  for (const model of Object.values(mongoose.models)) {
    const { toCreate } = await model.diffIndexes();
    if (toCreate.length) throw new Error(`Required indexes are missing or incompatible on ${model.modelName}.`);
  }
}

export function isDatabaseReady() {
  return mongoose.connection.readyState === 1 && (!env.app.isProduction || indexesVerified);
}

export async function checkDatabase() {
  if (!isDatabaseReady()) throw new Error('Database is unavailable.');
  await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2_000 });
}

mongoose.connection.on('disconnected', () => {
  // Avoid a spurious warning during the very first (failed) connection attempt.
  if (hasConnectedBefore) logger.warn('MongoDB disconnected.');
});
mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected.'));

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectDatabase();
  }, RETRY_DELAY_MS);
  // Do not keep the process alive just to retry.
  retryTimer.unref?.();
}

/**
 * Connect to MongoDB without crashing the process.
 *
 * On failure it retries a bounded number of times and keeps serving the API:
 * health reporting works, and data routes answer 503 through
 * `requireDatabase` until the connection is restored.
 */
export async function connectDatabase() {
  if (closing) return;
  if (mongoose.connection.readyState === 1) return;
  if (mongoose.connection.readyState === 2) return; // already connecting

  attempts += 1;
  try {
    await mongoose.connect(env.db.uri, {
      serverSelectionTimeoutMS: 5_000,
      maxPoolSize: 20,
      waitQueueTimeoutMS: 5_000,
      writeConcern: { w: 'majority', journal: true },
      autoCreate: !env.app.isProduction,
      autoIndex: !env.app.isProduction,
    });
    if (env.app.isProduction) await verifyDatabaseIndexes();
    indexesVerified = true;
    attempts = 0;
    hasConnectedBefore = true;
    logger.info('database.connected');
  } catch (error) {
    indexesVerified = false;
    if (mongoose.connection.readyState === 1) await mongoose.disconnect();
    logger.error('database.connection_failed', { attempt: attempts, type: error.name });
    if (attempts >= MAX_ATTEMPTS) {
      logger.error(
        'Giving up on MongoDB for now. Start a local MongoDB or set MONGODB_URI to a reachable ' +
          '(e.g. Atlas) connection string. Data routes will return 503 until the database is available.',
      );
      return;
    }
    scheduleRetry();
  }
}

/** Connection state for the health endpoint. */
export function getDatabaseStatus() {
  const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  const state = mongoose.connection.readyState;
  return {
    status: states[state] || 'unknown',
    ready: isDatabaseReady(),
  };
}

export async function disconnectDatabase() {
  closing = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  await mongoose.disconnect();
}
