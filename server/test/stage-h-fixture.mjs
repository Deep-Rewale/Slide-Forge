import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { makeFixPlan } from './quality-fix-fixtures.mjs';

export const mongoBinary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

export async function until(read, accept) {
  for (let turn = 0; turn < 200; turn += 1) {
    const value = await read();
    if (accept(value)) return value;
    await delay(30);
  }
  assert.fail('Timed out waiting for the saved state');
}

export async function startStageH(t) {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongo = await MongoMemoryServer.create({ binary: { systemBinary: mongoBinary } });
  const storage = await mkdtemp(path.join(os.tmpdir(), 'slideforge-stage-h-'));
  Object.assign(process.env, { NODE_ENV: 'test', AI_PROVIDER: 'mock', MONGODB_URI: mongo.getUri(),
    UPLOAD_STORAGE_PATH: storage, LOG_LEVEL: 'error',
    JWT_SECRET: 'slideforge-stage-test-persistent-secret-for-isolated-fixtures' });
  const { default: app } = await import('../src/app.js');
  const { default: mongoose } = await import('mongoose');
  const { default: User } = await import('../src/models/User.js');
  const { default: Project } = await import('../src/models/Project.js');
  const { default: UploadedFile } = await import('../src/models/UploadedFile.js');
  const { default: DocumentContent } = await import('../src/models/DocumentContent.js');
  const { default: Presentation } = await import('../src/models/Presentation.js');
  const { default: env } = await import('../src/config/env.js');
  const { signAccessToken } = await import('../src/services/tokenService.js');
  const { startWorkPolling } = await import('../src/services/durableWork.js');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const stop = startWorkPolling();
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await stop();
    await mongoose.disconnect();
    await mongo.stop();
    await rm(storage, { recursive: true, force: true });
  });
  const [owner, stranger] = await Promise.all(['owner', 'stranger'].map((name) =>
    User.create({ name, email: `${name}@example.test`, passwordHash: 'fixture' })));
  const project = await Project.create({ user: owner._id, name: 'Stage H fixtures' });

  const origin = `http://127.0.0.1:${server.address().port}`;
  const cookieFor = (actor = owner) => `${env.jwt.cookieName}=${signAccessToken({ id: String(actor._id), role: actor.role })}`;
  async function request(method, endpoint, body, actor = owner, requestOrigin = origin) {
    const headers = actor ? { Cookie: cookieFor(actor) } : {};
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${requestOrigin}/api${endpoint}`, {
      method, headers, body: body instanceof FormData ? body : body && JSON.stringify(body),
    });
    const data = res.headers.get('content-type')?.includes('json')
      ? await res.json() : { bytes: Buffer.from(await res.arrayBuffer()) };
    return { status: res.status, headers: res.headers, ...data };
  }

  async function createDeck() {
    const file = await UploadedFile.create({ project: project._id, originalName: 'revenue.csv', storedName: 'revenue.csv',
      extension: 'csv', mimeType: 'text/csv', size: 32, storagePath: 'uploads/fixture.csv', processingStatus: 'processed' });
    const source = { format: 'csv', row: 2 };
    const document = await DocumentContent.create({ file: file._id, project: project._id, fileType: 'csv', fileName: 'revenue.csv',
      processingRevision: 1, sourceReferences: [source], textBlocks: [{ source, type: 'text', text: 'North reached 120.' }],
      tables: [{ name: 'Revenue', header: ['Region', 'Sales'], rows: [['North', '120'], ['South', '95']] }] });
    const { buildFileCatalog } = await import('../src/services/ai/citations.js');
    const citation = [...buildFileCatalog({ fileId: String(file._id), fileName: file.originalName, references: [source] }).values()][0];
    const plan = makeFixPlan();
    plan.slides[0].bodyContent = '';
    for (const slide of plan.slides) slide.sourceReferences = [citation];
    plan.slides[3].chartData.source = { fileId: String(file._id), fileName: file.originalName, grid: 'Revenue', kind: 'table' };
    const { editedPlanSchema } = await import('../src/validators/planEditingSchemas.js');
    const canonical = editedPlanSchema.parse(plan);
    for (const slide of canonical.slides) slide.sourceReferences = [citation];
    const deck = await Presentation.create({ title: plan.title, owner: owner._id, project: project._id,
      sourceFiles: [file._id], status: 'planned', slideCount: plan.slides.length, plan: canonical });
    return { deck, document, file, plan: canonical, route: `/presentations/${deck._id}` };
  }

  return { request, createDeck, Presentation, DocumentContent, UploadedFile, owner, stranger, project, storage,
    stopWorkers: stop, origin, cookieFor };
}
