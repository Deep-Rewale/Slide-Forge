import { randomUUID } from 'node:crypto';
import { isDatabaseReady } from '../config/db.js';
import logger from '../utils/logger.js';

const LEASE_MS = 10 * 60_000;
const MAX_ATTEMPTS = 2;
const POLL_MS = 2_000;
const queues = [];
let stopping = false;

export function newWork() {
  return { availableAt: new Date(), attempts: 0 };
}

/**
 * @param {string} field lease path on the model (`work` by default). A second
 *   job type (e.g. quality analysis) uses its own lease/status fields on the
 *   same document so concurrent job kinds never claim each other's records.
 * @param {string} [identityField] job identity path to fence retargetable claims.
 */
export function createWorkQueue({
  name, model, pending, started, exhausted, increments, run, field = 'work', identityField, projection,
}) {
  let running;
  let signaled = false;
  const path = (leaf) => `${field}.${leaf}`;

  async function drain() {
    while (!stopping && isDatabaseReady()) {
      const due = { ...pending, [path('availableAt')]: { $lte: new Date() } };
      const token = randomUUID();
      const row = await model.findOneAndUpdate(
        { ...due, [path('attempts')]: { $lt: MAX_ATTEMPTS } },
        {
          $set: {
            ...started,
            [path('token')]: token,
            [path('availableAt')]: new Date(Date.now() + LEASE_MS),
          },
          $inc: { ...increments, [path('attempts')]: 1 },
        },
        { sort: { [path('availableAt')]: 1 }, returnDocument: 'after', timestamps: false, projection },
      ).lean();
      if (!row) {
        // Sweep only work that is still due and exhausted at the write.
        // Replaced leases start at zero attempts and cannot match.
        await model.updateMany(
          { ...due, [path('attempts')]: { $gte: MAX_ATTEMPTS } },
          { $set: exhausted, $unset: { [field]: 1 } },
          field === 'work' ? undefined : { timestamps: false },
        );
        return;
      }
      const filter = { _id: row._id, ...pending, [path('token')]: token };
      if (identityField) {
        const identity = identityField.split('.').reduce((value, key) => value?.[key], row);
        filter[identityField] = identity ?? null;
      }
      try {
        await run(row, filter, token);
      } catch (error) {
        logger.error('jobs.attempt_uncommitted', { queue: name, type: error.name, attempt: row[field].attempts });
        await model.updateOne(filter, {
          $set: { [path('availableAt')]: new Date(Date.now() + 15_000 * 2 ** (row[field].attempts - 1)) },
        }, { timestamps: false });
      }
    }
  }

  function kick() {
    if (stopping) return;
    signaled = true;
    if (running) return;
    signaled = false;
    running = drain().catch((error) => logger.error('jobs.dispatch_failed', { queue: name, type: error.name }))
      .finally(() => {
        running = null;
        if (signaled) kick();
      });
  }
  queues.push({ kick, idle: () => running });
  return kick;
}

export function startWorkPolling() {
  const tick = () => queues.forEach(({ kick }) => kick());
  const timer = setInterval(tick, POLL_MS);
  timer.unref();
  tick();
  return async () => {
    stopping = true;
    clearInterval(timer);
    await Promise.all(queues.map(({ idle }) => idle()));
  };
}
