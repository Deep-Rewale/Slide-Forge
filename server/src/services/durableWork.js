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

export function createWorkQueue({ name, model, pending, started, exhausted, increments, run }) {
  let running;
  let signaled = false;

  async function drain() {
    while (!stopping && isDatabaseReady()) {
      const due = { ...pending, 'work.availableAt': { $lte: new Date() } };
      const token = randomUUID();
      const row = await model.findOneAndUpdate(
        { ...due, 'work.attempts': { $lt: MAX_ATTEMPTS } },
        {
          $set: {
            ...started,
            'work.token': token,
            'work.availableAt': new Date(Date.now() + LEASE_MS),
          },
          $inc: { ...increments, 'work.attempts': 1 },
        },
        { sort: { 'work.availableAt': 1 }, returnDocument: 'after', timestamps: false },
      ).lean();
      if (!row) {
        await model.updateMany(
          { ...due, 'work.attempts': { $gte: MAX_ATTEMPTS } },
          { $set: exhausted, $unset: { work: 1 } },
        );
        return;
      }
      const filter = { _id: row._id, ...pending, 'work.token': token };
      try {
        await run(row, filter, token);
      } catch (error) {
        logger.error('jobs.attempt_uncommitted', { queue: name, type: error.name, attempt: row.work.attempts });
        await model.updateOne(filter, {
          $set: { 'work.availableAt': new Date(Date.now() + 15_000 * 2 ** (row.work.attempts - 1)) },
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
