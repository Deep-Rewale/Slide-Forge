/**
 * Development server with an in-memory MongoDB.
 *
 * For developers who have no local MongoDB: boots a throwaway database,
 * points the real server at it, then runs the API exactly as `npm run dev`
 * would. Data disappears when the process stops.
 *
 * Run with:  npm run dev:db
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
if (process.env.NODE_ENV === 'production') throw new Error('dev:db is unavailable in production.');
process.env.SLIDEFORGE_MEMORY_DB = '1';
const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongod.getUri('slideforge_dev');

console.log(`[dev-db] In-memory MongoDB ready at ${process.env.MONGODB_URI}`);

const stop = async () => {
  if (mongod) await mongod.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

await import('../src/server.js');
