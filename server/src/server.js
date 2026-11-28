import http from 'node:http';
import app from './app.js';
import env from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { recoverStaleProcessing } from './services/fileService.js';
import { recoverStalePlanning } from './services/presentationService.js';
import { startWorkPolling } from './services/durableWork.js';
import logger from './utils/logger.js';

const server = http.createServer(app);
let stopWork = async () => {};

async function startServer() {
  // Never rejects: connection failures are retried in the background and
  // reported through the health endpoint.
  await connectDatabase();

  // A restart while a file was parsing must not leave it stuck in
  // "processing" forever — mark those as failed so the UI offers a retry.
  recoverStaleProcessing().catch((error) =>
    logger.error('Failed to recover interrupted uploads.', error),
  );

  // Same for presentations that were mid-planning when the process stopped.
  recoverStalePlanning().catch((error) =>
    logger.error('Failed to recover interrupted planning runs.', error),
  );
  stopWork = startWorkPolling();

  server.listen(env.app.port, () => {
    logger.info(`${env.app.name} API listening on http://localhost:${env.app.port} (${env.app.env})`);
  });
}

startServer().catch((error) => {
  logger.error('Failed to start the server.', error);
  process.exit(1);
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received — shutting down gracefully.`);

  const forceExit = setTimeout(() => {
    logger.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 30_000);
  forceExit.unref?.();

  const drained = new Promise((resolve) => server.close(resolve));
  await Promise.all([stopWork(), drained]);
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('process.unhandled_rejection', { type: reason?.constructor?.name });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception — exiting.', error);
  process.exit(1);
});
