import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { ensureLocalMongo } from '../scripts/ensure-local-mongo.mjs';

const executable = process.platform === 'win32' ? 'mongod.exe' : 'mongod';
const binary = process.env.MONGOMS_SYSTEM_BINARY
  || fileURLToPath(new URL(`../.mongodb/bin/${executable}`, import.meta.url));

test('dev MongoDB requires explicit initialization, reuses a running instance, and recovers persisted data',
  { skip: !existsSync(binary), timeout: 50_000 }, async (t) => {
    const listener = createServer().listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const { port } = listener.address();
    await new Promise((done) => listener.close(done));
    const workDir = await mkdtemp(join(tmpdir(), 'slideforge-dev-mongo-'));
    const dataDir = join(workDir, 'data');
    const uri = `mongodb://127.0.0.1:${port}/slideforge_dev_test`;
    const options = { uri, port, binary, dataDir, logPath: join(workDir, 'mongod.log') };

    async function useDatabase(operation) {
      const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 2_000, socketTimeoutMS: 2_000 });
      try {
        return await operation(client);
      } finally {
        await client.close();
      }
    }

    async function stopDatabase() {
      await useDatabase((client) => client.db('admin').command({ shutdown: 1 })).catch((error) => {
        // mongod closes the connection while handling its shutdown command.
        if (!['MongoNetworkError', 'MongoServerSelectionError'].includes(error.name)) throw error;
      });
    }

    t.after(async () => {
      await stopDatabase();
      await rm(workDir, { recursive: true, maxRetries: 15, retryDelay: 200 });
    });

    await assert.rejects(ensureLocalMongo(options), /no bundled database exists/);
    assert.equal(existsSync(dataDir), false);
    assert.equal(await ensureLocalMongo({ ...options, initialize: true }), 'started');
    await useDatabase((client) => client.db().collection('projects').insertOne({ name: 'Retained project' }));
    assert.equal(await ensureLocalMongo(options), 'reused');
    await stopDatabase();

    assert.equal(await ensureLocalMongo(options), 'started');
    const project = await useDatabase((client) => client.db().collection('projects').findOne());
    assert.equal(project?.name, 'Retained project');
  });
