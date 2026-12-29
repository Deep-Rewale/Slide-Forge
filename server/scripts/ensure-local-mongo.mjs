import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const script = fileURLToPath(import.meta.url);
const serverDir = resolve(dirname(script), '..');
const localMongoDir = join(serverDir, '.mongodb');
const defaultUri = 'mongodb://127.0.0.1:27017/slideforge';

async function reachable(uri) {
  const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 600, socketTimeoutMS: 600 });
  try {
    await client.db().command({ ping: 1 });
    return true;
  } catch {
    return false;
  } finally {
    await client.close();
  }
}

export async function ensureLocalMongo({ uri, port, binary, dataDir, logPath, initialize = false }) {
  if (await reachable(uri)) return 'reused';
  if (!existsSync(binary)) {
    throw new Error(`Local MongoDB is unreachable and the bundled executable is missing: ${binary}`);
  }
  if (!existsSync(join(dataDir, 'WiredTiger'))) {
    if (!initialize) {
      throw new Error('Local MongoDB is unreachable and no bundled database exists. Start your existing database, or run node server/scripts/ensure-local-mongo.mjs --init from the repository root to create a new one.');
    }
    mkdirSync(dataDir, { recursive: true });
  }

  const child = spawn(binary, [
    '--bind_ip', '127.0.0.1', '--port', String(port), '--dbpath', dataDir,
    '--logpath', logPath, '--logappend',
  ], { detached: true, stdio: 'ignore', windowsHide: true });
  let spawnFailed = false;
  child.once('error', () => { spawnFailed = true; });
  child.unref();

  const deadline = Date.now() + 10_000;
  do {
    if (await reachable(uri)) {
      return child.exitCode === null && child.signalCode === null && !spawnFailed ? 'started' : 'reused';
    }
    if (spawnFailed) break;
    await delay(200);
  } while (Date.now() < deadline);
  throw new Error(`Bundled MongoDB did not become ready on port ${port}. Check ${logPath}.`);
}

async function main() {
  dotenv.config({ path: join(serverDir, '.env'), quiet: true });
  const initialize = process.argv.includes('--init');
  const uri = process.env.MONGODB_URI?.trim() || defaultUri;
  const bundledPort = /^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::27017)?\/[a-zA-Z0-9_-]+$/i.test(uri);
  if (process.env.NODE_ENV === 'production' || !bundledPort) {
    if (initialize) throw new Error('Bundled MongoDB initialization requires a development URI on the default local port with no credentials or connection options.');
    return;
  }
  const binary = join(localMongoDir, 'bin', process.platform === 'win32' ? 'mongod.exe' : 'mongod');
  const result = await ensureLocalMongo({
    uri,
    port: 27017,
    binary,
    dataDir: join(localMongoDir, 'data'),
    logPath: join(localMongoDir, 'mongod-local.log'),
    initialize,
  });
  console.log(`[dev] Local MongoDB is ready on port 27017 (${result}).`);
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  main().catch((error) => {
    console.error(`[dev] ${error.message}`);
    process.exitCode = 1;
  });
}
