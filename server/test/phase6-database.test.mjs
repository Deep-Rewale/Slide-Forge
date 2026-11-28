import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

test('persistent Mongo: indexes, uniqueness, restart recovery and claim fencing', { skip: !binary, timeout: 35_000 }, async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'slideforge-db-'));
  const dbPath = path.join(root, 'db');
  await fs.mkdir(dbPath);
  const instance = await MongoMemoryServer.create({
    binary: { systemBinary: binary },
    instance: { storageEngine: 'wiredTiger', dbPath, ip: '127.0.0.1' },
  });
  t.after(async () => {
    await mongoose.disconnect();
    await instance.stop({ doCleanup: false, force: false });
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const uri = instance.getUri('slideforge_phase6');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: uri,
    STORAGE_PROVIDER: 'local',
    UPLOAD_STORAGE_PATH: path.join(root, 'objects'),
    AI_PROVIDER: 'mock',
    LOG_LEVEL: 'error',
  });
  const prod = {
    ...process.env,
    NODE_ENV: 'production',
    AI_PROVIDER: 'openai',
    JWT_SECRET: 'test-only-secret-with-more-than-32-characters',
    CORS_ORIGIN: 'https://app.example',
  };
  const indexCommand = (args = [], env = prod) => spawnSync(process.execPath, ['scripts/db-indexes.mjs', ...args], {
    encoding: 'utf8', env, timeout: 7500,
  });
  assert.notEqual(indexCommand([], { ...prod, SLIDEFORGE_MEMORY_DB: '1' }).status, 0);
  assert.notEqual(indexCommand([], { ...prod, MONGODB_URI: 'https://fixture.invalid' }).status, 0);
  assert.notEqual(indexCommand().status, 0);
  const applied = indexCommand(['--apply']);
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(indexCommand().status, 0);
  const { default: User } = await import('../src/models/User.js');
  const { createWorkQueue, newWork, startWorkPolling } = await import('../src/services/durableWork.js');
  const schema = new mongoose.Schema({
    status: String,
    work: { availableAt: Date, attempts: Number, token: String },
  });
  const Job = mongoose.model('Phase6FixtureJob', schema);
  await mongoose.connect(uri, { autoIndex: false });
  const user = { name: 'Test Owner', email: 'qa@example.test', passwordHash: 'fixture' };
  await User.create(user);
  await assert.rejects(User.create(user), { code: 11000 });
  const interrupted = await Job.create({ status: 'pending', work: { ...newWork(), attempts: 1, token: 'previous' } });
  const exhausted = await Job.create({ status: 'pending', work: { ...newWork(), attempts: 2, token: 'previous' } });
  await mongoose.connection.db.admin().command({ fsync: 1 });
  await mongoose.disconnect();
  await instance.stop({ doCleanup: false, force: false });
  await instance.start();
  await mongoose.connect(instance.getUri('slideforge_phase6'), { autoIndex: false });
  assert.equal(await User.countDocuments({ email: user.email }), 1);
  const tools = process.env.SLIDEFORGE_MONGO_TOOLS;
  if (tools) {
    const archive = path.join(root, 'backup.gz');
    const tool = (name, args) => spawnSync(path.join(tools, name + (process.platform === 'win32' ? '.exe' : '')), args, {
      encoding: 'utf8', timeout: 10_000,
    });
    const dump = tool('mongodump', ['--uri', instance.getUri('slideforge_phase6'), `--archive=${archive}`, '--gzip']);
    assert.equal(dump.status, 0, dump.stderr);
    const restore = tool('mongorestore', ['--uri', instance.getUri(), `--archive=${archive}`, '--gzip',
      '--nsFrom=slideforge_phase6.*', '--nsTo=slideforge_restore.*']);
    assert.equal(restore.status, 0, restore.stderr);
    const restored = mongoose.connection.client.db('slideforge_restore');
    assert.equal(await restored.collection('users').countDocuments({ email: user.email }), 1);
    assert.ok((await restored.collection('users').indexes()).some((index) => index.key.email === 1 && index.unique));
    assert.equal(await restored.collection(Job.collection.name).countDocuments({ status: 'pending' }), 2);
    console.log('Backup drill: restored a disposable namespace, including user uniqueness and two queued records.');
  }
  let runs = 0;
  const queue = {
    name: 'test',
    model: Job,
    pending: { status: 'pending' },
    started: {},
    exhausted: { status: 'failed' },
    async run(row, filter) {
      runs += 1;
      assert.equal(row.work.attempts, 2);
      const stale = await Job.updateOne({ _id: row._id, 'work.token': 'previous' }, { $set: { status: 'stale' } });
      assert.equal(stale.matchedCount, 0);
      await Job.updateOne(filter, { $set: { status: 'done' }, $unset: { work: 1 } });
    },
  };
  createWorkQueue(queue);
  createWorkQueue(queue);
  const stop = startWorkPolling();
  try {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (await Job.countDocuments({ status: 'pending' }) === 0) break;
      await delay(50);
    }
    assert.equal((await Job.findById(interrupted._id)).status, 'done');
    assert.equal((await Job.findById(exhausted._id)).status, 'failed');
    assert.equal(runs, 1);
  } finally {
    await stop();
  }

  await t.test('retention maintenance purges deleted-project records and bytes only in apply mode', async () => {
    const db = mongoose.connection.db;
    const id = () => new mongoose.Types.ObjectId();
    const owner = id();
    const deletedProject = id();
    const liveProject = id();
    const old = new Date(Date.now() - 48 * 60 * 60_000);
    await db.collection('projects').insertOne({ _id: liveProject, user: owner, updatedAt: old });
    const oldFile = id();
    const deckId = id();
    const liveDeckId = id();
    for (const [project, name, fileId, presentationId] of [
      [deletedProject, 'deleted', oldFile, deckId], [liveProject, 'live', id(), liveDeckId],
    ]) {
      await db.collection('uploadedfiles').insertOne({ _id: fileId, project, storagePath: `uploads/${name}.txt`, updatedAt: old });
      await db.collection('documentcontents').insertOne({ file: fileId, project, updatedAt: old });
      await db.collection('presentations').insertOne({ _id: presentationId, project, owner, generatedFilePath: `generated/${name}.pptx`, updatedAt: old });
      await db.collection('slides').insertOne({ presentation: presentationId, updatedAt: old });
    }
    const rootPath = process.env.UPLOAD_STORAGE_PATH;
    for (const key of ['uploads/deleted.txt', 'uploads/live.txt', 'generated/deleted.pptx', 'generated/live.pptx']) {
      const target = path.join(rootPath, key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, key);
      await fs.utimes(target, old, old);
    }
    const cleanup = (args = []) => spawnSync(process.execPath, ['scripts/storage-cleanup.mjs', ...args], {
      env: { ...process.env, MONGODB_URI: instance.getUri('slideforge_phase6') },
      encoding: 'utf8',
      timeout: 7500,
    });
    const dry = cleanup();
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /"uploadedFiles":1,"documentContents":1,"presentations":1,"slides":1.*2 stored objects/);
    assert.ok(await db.collection('presentations').findOne({ _id: deckId }));
    await fs.access(path.join(rootPath, 'generated/deleted.pptx'));
    const applied = cleanup(['--apply']);
    assert.equal(applied.status, 0, applied.stderr);
    assert.match(applied.stdout, /"uploadedFiles":1,"documentContents":1,"presentations":1,"slides":1.*2 stored objects/);
    for (const collection of ['uploadedfiles', 'documentcontents', 'presentations']) {
      assert.equal(await db.collection(collection).countDocuments({ project: deletedProject }), 0);
      assert.equal(await db.collection(collection).countDocuments({ project: liveProject }), 1);
    }
    assert.equal(await db.collection('slides').countDocuments({ presentation: deckId }), 0);
    assert.equal(await db.collection('slides').countDocuments({ presentation: liveDeckId }), 1);
    for (const key of ['uploads/deleted.txt', 'generated/deleted.pptx']) {
      await assert.rejects(fs.access(path.join(rootPath, key)), { code: 'ENOENT' });
    }
    for (const key of ['uploads/live.txt', 'generated/live.pptx']) await fs.access(path.join(rootPath, key));
    assert.match(cleanup(['--apply']).stdout, /"uploadedFiles":0,"documentContents":0,"presentations":0,"slides":0.*0 stored objects/);
  });
});
