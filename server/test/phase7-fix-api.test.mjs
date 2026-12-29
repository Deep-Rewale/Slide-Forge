import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { makeFixPlan } from './quality-fix-fixtures.mjs';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

test('Stage E API, persistence and durable reanalysis', { skip: !binary, timeout: 90_000 }, async (t) => {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongo = await MongoMemoryServer.create({ binary: { systemBinary: binary } });
  const storage = await fs.mkdtemp(path.join(os.tmpdir(), 'slideforge-fix-api-'));
  Object.assign(process.env, {
    NODE_ENV: 'test', CORS_ORIGIN: 'http://localhost:5173', TRUST_PROXY: '', STORAGE_PROVIDER: 'local',
    AI_PROVIDER: 'mock', LOG_LEVEL: 'error', MONGODB_URI: mongo.getUri(), UPLOAD_STORAGE_PATH: storage,
  });
  const { default: app } = await import('../src/app.js');
  const { default: env } = await import('../src/config/env.js');
  const { default: mongoose } = await import('mongoose');
  const { default: User } = await import('../src/models/User.js');
  const { default: Project } = await import('../src/models/Project.js');
  const { default: Presentation } = await import('../src/models/Presentation.js');
  const { default: UploadedFile } = await import('../src/models/UploadedFile.js');
  const { default: DocumentContent } = await import('../src/models/DocumentContent.js');
  const { startWorkPolling } = await import('../src/services/durableWork.js');
  const { signAccessToken } = await import('../src/services/tokenService.js');
  const { analyzeSavedPresentation, runQualityAnalysis, startQualityAnalysis } = await import('../src/services/presentation/quality/qualityService.js');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const stop = startWorkPolling();
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await stop();
    await mongoose.disconnect();
    await mongo.stop();
    await fs.rm(storage, { recursive: true, force: true });
  });

  const user = (label) => User.create({ name: label, email: `${label}@example.test`, passwordHash: 'fixture' });
  const owner = await user('Owner');
  const other = await user('Other');
  const project = await Project.create({ user: owner._id, name: 'Approvals' });
  const cookie = (entry) => `${env.jwt.cookieName}=${signAccessToken({ id: String(entry._id), role: entry.role })}`;
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(method, endpoint, body, actor = owner) {
    const multipart = body instanceof FormData;
    const res = await fetch(`${base}${endpoint}`, {
      method,
      headers: { ...(actor && { Cookie: cookie(actor) }), ...(body && !multipart && { 'Content-Type': 'application/json' }) },
      body: multipart ? body : body && JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, ...json };
  }
  async function until(read, matches) {
    for (let turn = 0; turn < 160; turn += 1) {
      const value = await read();
      if (matches(value)) return value;
      await delay(40);
    }
    assert.fail('Timed out waiting for the expected durable state.');
  }
  const uploaded = new FormData();
  uploaded.append('files', new Blob([await fs.readFile(new URL('./fixtures/sample.csv', import.meta.url))], { type: 'text/csv' }), 'results.csv');
  const upload = await request('POST', `/projects/${project._id}/files/upload`, uploaded);
  assert.equal(upload.status, 201);
  const fileId = upload.data.files[0].id;
  const fileState = () => UploadedFile.findById(fileId).lean();
  await until(fileState, (file) => file.processingStatus === 'processed');

  const stored = (deck) => Presentation.findById(deck._id).select('+qualityReport +qualitySourceEpoch').lean();
  const endpoint = (deck) => `/presentations/${deck._id}/quality`;
  const quality = (deck) => request('GET', endpoint(deck)).then(({ data }) => data.quality);
  const preview = (deck, body, actor) => request('POST', `${endpoint(deck)}/fixes/preview`, body, actor);
  const apply = (deck, body, actor) => request('POST', `${endpoint(deck)}/fixes/apply`, body, actor);
  const confirmed = (input, response) => ({ ...input, confirmed: true, confirmationToken: response.data.preview.confirmationToken });

  async function makeDeck({ sources = true, legacy = false, extraManual = false } = {}) {
    const plan = makeFixPlan();
    for (const slide of plan.slides) {
      slide.sourceReferences = sources ? slide.sourceReferences.map((ref) => ({ ...ref, fileId })) : [];
    }
    if (sources) plan.slides[3].chartData.source = { fileId, fileName: 'results.csv', kind: 'table', grid: 'results' };
    else delete plan.slides[3].chartData;
    if (legacy) plan.slides[3].textPlacement = { title: { x: 0, y: .1, w: .3, h: .1, align: 'left' } };
    if (extraManual) plan.slides[0].type = 'agenda';
    const deck = await Presentation.create({
      project: project._id, owner: owner._id, title: plan.title, status: 'generated',
      generatedFilePath: 'generated/fixture.pptx', generatedPlanVersion: 0, generationStatus: 'generated',
      visualStyle: 'professional', slideCount: plan.slides.length, sourceFiles: sources ? [fileId] : [], plan,
    });
    const report = await analyzeSavedPresentation(await stored(deck));
    const findingIds = report.findings.filter(({ autoFixable }) => autoFixable).map(({ id }) => id);
    assert.equal(findingIds.length, 2);
    return { deck, report, input: { planVersion: report.presentationVersion, reportUpdatedAt: report.updatedAt, findingIds } };
  }

  await t.test('strict request shape, authenticated and owner-scoped preview/apply', async () => {
    const { deck, input } = await makeDeck();
    const approval = await preview(deck, input);
    assert.equal(approval.status, 200);
    const payload = confirmed(input, approval);
    for (const [operation, body] of [[preview, input], [apply, payload]]) {
      assert.equal((await operation(deck, body, null)).status, 401);
      assert.equal((await operation(deck, body, other)).status, 404);
      assert.equal((await operation({ _id: new mongoose.Types.ObjectId() }, body)).status, 404);
      assert.equal((await operation({ _id: 'bad-id' }, body)).status, 400);
      assert.equal((await operation(deck, { ...body, path: 'slides.0.chartData' })).status, 400);
      assert.equal((await operation(deck, { ...body, findingIds: Array(9).fill(input.findingIds[0]) })).status, 400);
    }
    assert.equal((await apply(deck, { ...payload, confirmed: false })).status, 400);
    assert.equal((await apply(deck, { ...payload, confirmationToken: '0'.repeat(64) })).status, 409);
  });

  await t.test('read-only preview, one confirmed fix, and automatic current report for the new revision', async () => {
    const { deck, input } = await makeDeck();
    input.findingIds = input.findingIds.slice(0, 1);
    const before = await stored(deck);
    const approval = await preview(deck, input);
    assert.equal(approval.status, 200);
    assert.deepEqual(await stored(deck), before);
    assert.equal(approval.data.preview.sourceRevisions[0].fileId, fileId);
    assert.deepEqual(approval.data.preview, (await preview(deck, input)).data.preview);
    const { data, status } = await apply(deck, confirmed(input, approval));
    assert.equal(status, 200, JSON.stringify(data));
    assert.equal(data.presentation.planVersion, 1);
    assert.equal(data.presentation.visualStyle, before.visualStyle);
    assert.equal(data.presentation.generation.stale, true);
    assert.equal(data.quality.status, 'queued');
    assert.equal(data.quality.reportStatus, 'stale');
    assert.equal(data.quality.report, null);
    assert.deepEqual(data.appliedFindingIds, input.findingIds);
    const after = await until(() => quality(deck), (state) => state.status === 'current');
    assert.equal(after.report.presentationVersion, 1);
    assert.deepEqual(after.report.findings.filter(({ autoFixable }) => autoFixable).map(({ slideNumber }) => slideNumber), [3]);
    const saved = await stored(deck);
    assert.deepEqual(saved.plan.slides.filter((slide) => slide.slideNumber !== 2), before.plan.slides.filter((slide) => slide.slideNumber !== 2));
    assert.deepEqual(saved.plan.slides[1].sourceReferences, before.plan.slides[1].sourceReferences);
    assert.equal(saved.generatedFilePath, before.generatedFilePath);
    assert.equal((await apply(deck, confirmed(input, approval))).status, 409);
    const edit = (planVersion, presentationPlan) => request('PATCH', `/presentations/${deck._id}`, { planVersion, presentationPlan });
    assert.equal((await edit(1, before.plan)).status, 200);
    assert.equal((await quality(deck)).status, 'stale');
    assert.deepEqual((await stored(deck)).plan.slides[1].textPlacement, before.plan.slides[1].textPlacement);
    assert.equal((await edit(2, saved.plan)).status, 200);
    assert.equal((await quality(deck)).status, 'stale');
    assert.deepEqual((await stored(deck)).plan.slides[1].textPlacement, saved.plan.slides[1].textPlacement);
  });

  await t.test('concurrent compatible batch applies once, atomically', async () => {
    const { deck, input } = await makeDeck({ sources: false });
    const approval = await preview(deck, input);
    assert.equal(approval.status, 200);
    const attempts = await Promise.all([apply(deck, confirmed(input, approval)), apply(deck, confirmed(input, approval))]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
    const winner = attempts.find(({ status }) => status === 200);
    assert.equal(winner.data.appliedFindingIds.length, 2);
    const current = await until(() => quality(deck), (state) => state.status === 'current');
    assert.equal(current.presentationVersion, 1);
    assert.ok(!current.report.findings.some(({ autoFixable }) => autoFixable));
    const after = await stored(deck);
    for (const operation of approval.data.preview.operations) {
      assert.deepEqual(after.plan.slides[operation.slideNumber - 1].textPlacement[operation.element], operation.proposed);
    }
  });

  await t.test('unrecognized, manual, legacy, substituted and unsafe selections never partially apply', async () => {
    const { deck, input } = await makeDeck({ extraManual: true });
    const before = await stored(deck);
    const approval = await preview(deck, input);
    assert.equal(approval.status, 200);
    assert.equal((await apply(deck, { ...confirmed(input, approval), findingIds: input.findingIds.slice(0, 1) })).status, 409);
    assert.equal((await preview(deck, { ...input, findingIds: [input.findingIds[0], 'missing-title:1:999'] })).status, 422);
    const manual = before.qualityReport.findings.find(({ autoFixable }) => !autoFixable);
    assert.ok(manual);
    assert.equal((await apply(deck, { ...confirmed(input, approval), findingIds: [input.findingIds[0], manual.id] })).status, 422);
    assert.deepEqual(await stored(deck), before);
    const legacy = await makeDeck({ legacy: true });
    assert.equal((await preview(legacy.deck, legacy.input)).status, 422);
  });

  await t.test('plan and source revisions separately invalidate a previously reviewed selection', async () => {
    const newerPlan = await makeDeck({ sources: false });
    const approvedPlan = await preview(newerPlan.deck, newerPlan.input);
    await Presentation.updateOne({ _id: newerPlan.deck._id }, { $inc: { planVersion: 1 } });
    assert.equal((await apply(newerPlan.deck, confirmed(newerPlan.input, approvedPlan))).status, 409);
    const newerSource = await makeDeck();
    const approvedSource = await preview(newerSource.deck, newerSource.input);
    assert.equal((await request('POST', `/files/${fileId}/reprocess`, {})).status, 202);
    await until(fileState, (row) => row.processingStatus === 'processed');
    assert.equal((await quality(newerSource.deck)).status, 'stale');
    assert.equal((await apply(newerSource.deck, confirmed(newerSource.input, approvedSource))).status, 409);
    assert.equal((await stored(newerSource.deck)).planVersion, 0);
  });

  await t.test('a source extraction committed after the final read still fences the apply', async (t) => {
    const { deck, input } = await makeDeck();
    const approval = await preview(deck, input);
    assert.equal(approval.status, 200);
    const real = Presentation.findOneAndUpdate.bind(Presentation);
    let raced = false;
    t.mock.method(Presentation, 'findOneAndUpdate', (filter, update, options) => {
      if (update.$set?.plan && String(filter._id) === String(deck._id)) return {
        select() { return this; },
        async lean() {
          raced = true;
          assert.equal((await request('POST', `/files/${fileId}/reprocess`, {})).status, 202);
          await until(fileState, (row) => row.processingStatus === 'processed');
          return real(filter, update, options).select('+qualityReport').lean();
        },
      };
      return real(filter, update, options);
    });
    assert.equal((await apply(deck, confirmed(input, approval))).status, 409);
    assert.ok(raced);
    assert.equal((await stored(deck)).planVersion, 0);
  });

  await t.test('obsolete claim cannot overwrite new work; a failed job is retryable without reverting fixes', async (t) => {
    const { deck, input, report } = await makeDeck({ sources: false });
    const approval = await preview(deck, input);
    const old = await stored(deck);
    const oldIdentity = { presentationId: report.presentationId, presentationVersion: 0, sourceRevisions: [], analysisVersion: report.analysisVersion };
    const updateOne = Presentation.updateOne.bind(Presentation);
    const commits = [];
    let fail = true;
    t.mock.method(Presentation, 'updateOne', (filter, update, options) => {
      if (String(filter._id) === String(deck._id) && update.$set?.qualityReport?.presentationVersion === 1 && fail) {
        commits.push(filter['qualityWork.token']);
        throw new Error('Injected report persistence failure');
      }
      return updateOne(filter, update, options);
    });
    assert.equal((await apply(deck, confirmed(input, approval))).status, 200);
    await runQualityAnalysis({ ...old, qualityJob: { identity: oldIdentity } }, {
      _id: deck._id, 'qualityWork.token': 'superseded', 'qualityJob.identity': oldIdentity,
    });
    for (const attempt of [1, 2]) {
      await until(() => stored(deck), (row) => row.qualityWork?.attempts === attempt && commits.length >= attempt
        && new Date(row.qualityWork.availableAt) < new Date(Date.now() + 60_000));
      await updateOne({ _id: deck._id }, { $set: { 'qualityWork.availableAt': new Date(0) } }, { timestamps: false });
      startQualityAnalysis();
    }
    const failed = await until(() => quality(deck), (state) => state.status === 'failed');
    assert.equal(failed.job.retryable, true);
    assert.equal(failed.presentationVersion, 1);
    assert.equal(failed.report, null);
    assert.equal(new Set(commits).size, 2);
    fail = false;
    assert.equal((await request('POST', `${endpoint(deck)}/analyze`, {})).status, 202);
    const after = await until(() => quality(deck), (state) => state.status === 'current');
    assert.equal(after.report.presentationVersion, 1);
    assert.equal((await stored(deck)).qualityWork, undefined);
    assert.ok(await DocumentContent.exists({ file: fileId }));
  });
});
