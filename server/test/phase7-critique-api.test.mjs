import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { makeFixPlan } from './quality-fix-fixtures.mjs';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');
const privateFields = '+critiqueStatus +critiqueJob +critiqueWork +critiqueReport +qualityReport';

test('Stage F authenticated critique API and durable worker', { skip: !binary, timeout: 90_000 }, async (t) => {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongo = await MongoMemoryServer.create({ binary: { systemBinary: binary } });
  Object.assign(process.env, {
    NODE_ENV: 'test', AI_PROVIDER: 'mock', AI_API_KEY: '', GEMINI_API_KEY: '',
    OPENAI_API_KEY: 'adapter-test-credential', LOG_LEVEL: 'error', MONGODB_URI: mongo.getUri(),
  });
  const { default: app } = await import('../src/app.js');
  const { default: env } = await import('../src/config/env.js');
  const { default: mongoose } = await import('mongoose');
  const { default: Presentation } = await import('../src/models/Presentation.js');
  const { default: Project } = await import('../src/models/Project.js');
  const { default: User } = await import('../src/models/User.js');
  const { default: UploadedFile } = await import('../src/models/UploadedFile.js');
  const { default: DocumentContent } = await import('../src/models/DocumentContent.js');
  const { signAccessToken } = await import('../src/services/tokenService.js');
  const { setAiProviderForTests } = await import('../src/services/ai/aiProvider.js');
  const { requestCritique, getCritiqueState, runCritique } = await import('../src/services/presentation/quality/critiqueService.js');
  const { analyzeSavedPresentation } = await import('../src/services/presentation/quality/qualityService.js');
  const { startWorkPolling } = await import('../src/services/durableWork.js');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const stop = startWorkPolling();
  const originalFetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = originalFetch;
    await new Promise((resolve) => server.close(resolve));
    await stop();
    await mongoose.disconnect();
    await mongo.stop();
  });

  const createUser = (label) => User.create({ name: label, email: `${label}@example.test`, passwordHash: 'test-digest' });
  const owner = await createUser('Reviewer');
  const ownerId = String(owner._id);
  const outsider = await createUser('Outsider');
  const project = await Project.create({ user: owner._id, name: 'Critique fixtures' });
  async function request(method, endpoint, body, actor = owner) {
    const headers = actor ? { Cookie: `${env.jwt.cookieName}=${signAccessToken({ id: String(actor._id), role: actor.role })}` } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await originalFetch(`http://127.0.0.1:${server.address().port}/api${endpoint}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, cache: response.headers.get('cache-control'), ...await response.json() };
  }
  const path = (deck) => `/presentations/${deck._id}/quality/critique`;
  const saved = (deck) => Presentation.findById(deck._id).select(privateFields).lean();
  const state = (deck) => getCritiqueState(ownerId, deck._id);
  const enqueue = (deck, planVersion = 0) => requestCritique(ownerId, deck._id, { planVersion });
  async function until(read, predicate) {
    for (let turn = 0; turn < 180; turn += 1) {
      try {
        const result = await read();
        if (predicate(result)) return result;
      } catch (error) {
        if (error.statusCode !== 409) throw error;
      }
      await delay(35);
    }
    assert.fail('Timed out waiting for the expected durable state.');
  }
  async function makeDeck(sourceFiles = [], user = owner, projectId = project._id) {
    const plan = makeFixPlan();
    for (const slide of plan.slides) slide.sourceReferences = [];
    delete plan.slides[3].chartData; // existing editor requires provenance on native chart edits
    return Presentation.create({ title: plan.title, plan, owner: user._id, project: projectId,
      status: 'planned', sourceFiles, objective: 'Explain the quarterly results.' });
  }
  const vendorResult = (text = '{"findings":[]}') =>
    Response.json({ choices: [{ finish_reason: 'stop', message: { content: text } }] });
  function holdFirstCall(complete = () => vendorResult()) {
    const arrived = Promise.withResolvers();
    const release = Promise.withResolvers();
    let calls = 0;
    globalThis.fetch = async (_url, { body }) => {
      if (++calls === 1) {
        arrived.resolve();
        await release.promise;
      }
      return complete(JSON.parse(body));
    };
    return { arrived: arrived.promise, release: release.resolve, calls: () => calls };
  }

  await t.test('auth, ownership, strict POST, concurrent deduplication, poll, preservation, Stage E invalidation', async () => {
    const deck = await makeDeck();
    await analyzeSavedPresentation(await saved(deck));
    const before = await saved(deck);
    assert.equal((await request('GET', path(deck), undefined, null)).status, 401);
    assert.equal((await request('GET', path(deck), undefined, outsider)).status, 404);
    assert.equal((await request('POST', path(deck), { planVersion: 0 }, outsider)).status, 404);
    assert.equal((await request('POST', path(deck), { planVersion: 0, model: 'other' })).status, 400);
    assert.equal((await request('POST', path(deck), {})).status, 400);
    assert.equal((await request('POST', path(deck), { planVersion: 4 })).status, 409);
    assert.equal((await request('GET', path(deck))).data.critique.status, 'not_requested');
    const responses = await Promise.all([1, 2].map(() => request('POST', path(deck), { planVersion: 0 })));
    assert.ok(responses.every((res) => [200, 202].includes(res.status)), JSON.stringify(responses));
    assert.equal(responses.filter(({ data }) => !data.critique.deduplicated).length, 1);
    const status = await until(() => request('GET', `${path(deck)}/status`), (res) => res.data?.critique.status === 'current');
    assert.equal(status.data.critique.report, null);
    const response = await request('GET', path(deck));
    assert.equal(response.cache, 'private, no-store');
    assert.equal(response.data.critique.report.provider, 'mock');
    assert.ok(response.data.critique.report.findings.every(({ origin, autoFixable }) => origin === 'ai' && autoFixable === false));
    assert.deepEqual((await saved(deck)).plan, before.plan);
    assert.deepEqual((await saved(deck)).qualityReport, before.qualityReport);
    assert.deepEqual((await saved(deck)).updatedAt, before.updatedAt);
    const critiqueJobId = (await saved(deck)).critiqueJob.id;
    assert.equal((await request('POST', path(deck), { planVersion: 0 })).status, 200);
    const input = { planVersion: 0, reportUpdatedAt: before.qualityReport.updatedAt,
      findingIds: before.qualityReport.findings.filter(({ autoFixable }) => autoFixable).map(({ id }) => id) };
    const fixes = `/presentations/${deck._id}/quality/fixes`;
    const preview = await request('POST', `${fixes}/preview`, input);
    assert.equal(preview.status, 200, JSON.stringify(preview));
    const apply = await request('POST', `${fixes}/apply`, { ...input, confirmed: true,
      confirmationToken: preview.data.preview.confirmationToken });
    assert.equal(apply.status, 200, JSON.stringify(apply));
    const stale = await state(deck);
    assert.equal(stale.status, 'stale');
    assert.equal(stale.report, null);
    assert.equal((await saved(deck)).critiqueJob.id, critiqueJobId);
  });

  await t.test('replacement request fences an in-flight worker after an editor save', async () => {
    setAiProviderForTests('openai');
    const hold = holdFirstCall();
    try {
      const deck = await makeDeck();
      assert.equal((await enqueue(deck)).status, 'queued');
      await hold.arrived;
      assert.equal((await state(deck)).status, 'processing');
      const old = await saved(deck);
      const slide = { ...old.plan.slides[1], title: 'Updated by the author' };
      const plan = { ...old.plan, slides: old.plan.slides.with(1, slide) };
      const edited = await request('PATCH', `/presentations/${deck._id}`, { planVersion: 0, presentationPlan: plan });
      assert.equal(edited.status, 200, JSON.stringify(edited));
      assert.equal((await state(deck)).status, 'stale');
      assert.equal((await enqueue(deck, 1)).status, 'queued');
      const newer = await saved(deck);
      assert.notEqual(newer.critiqueJob.id, old.critiqueJob.id);
      await runCritique(old, { _id: old._id, 'critiqueJob.id': old.critiqueJob.id, 'critiqueWork.token': old.critiqueWork.token });
      assert.equal((await saved(deck)).critiqueJob.id, newer.critiqueJob.id);
      hold.release();
      const done = await until(() => state(deck), (result) => result.status === 'current');
      assert.equal(done.report.presentationVersion, 1);
      assert.equal((await saved(deck)).plan.slides[1].title, slide.title);
      assert.equal(hold.calls(), 2);
    } finally {
      hold.release();
      globalThis.fetch = originalFetch;
      setAiProviderForTests(null);
    }
  });

  await t.test('source revisions fence in-flight work and require an explicit new request', async () => {
    setAiProviderForTests('openai');
    const sentExcerpts = [];
    const hold = holdFirstCall(({ messages }) => {
      const slide = JSON.parse(messages[1].content).slides[1];
      sentExcerpts.push(slide.sources['s2-a'].excerpt);
      return vendorResult(JSON.stringify({ findings: [{
        category: 'evidence', topic: 'citation-relationship', severity: 'info', scope: 'slide', slideNumber: 2,
        title: 'Explain the context of the citation', explanation: 'The source line and the label need a clearer connection.',
        suggestion: 'Connect the claim to the period in the cited line.', confidence: 'limited',
        evidenceIds: ['e2-body'], sourceIds: ['s2-a'],
      }] }));
    });
    try {
      const file = await UploadedFile.create({ project: project._id, originalName: 'metrics.txt', storedName: 'metrics.txt',
        extension: 'txt', mimeType: 'text/plain', size: 12, storagePath: 'fixture/metrics.txt', processingStatus: 'processed' });
      const block = { type: 'text', text: 'Initial cited excerpt.', source: { format: 'txt', line: 1 } };
      const source = await DocumentContent.create({ project: project._id, file: file._id, fileName: 'metrics.txt',
        fileType: 'txt', processingRevision: 1, textBlocks: [block] });
      const deck = await makeDeck([file._id]);
      deck.plan.slides[1].sourceReferences = [{ fileId: String(file._id), refKey: 'txt:l1' }];
      deck.markModified('plan');
      await deck.save();
      await enqueue(deck);
      await hold.arrived;
      await Presentation.updateOne({ _id: deck._id }, { $inc: { qualitySourceEpoch: 1 } }, { timestamps: false });
      await DocumentContent.updateOne({ _id: source._id }, {
        $inc: { processingRevision: 1 }, $set: { textBlocks: [{ ...block, text: 'New cited excerpt.' }] },
      });
      hold.release();
      await until(() => saved(deck), (row) => row.critiqueStatus === 'stale');
      assert.equal((await state(deck)).report, null);
      assert.equal(hold.calls(), 1);
      await enqueue(deck);
      const done = await until(() => state(deck), (result) => result.status === 'current');
      assert.equal(done.report.sourceRevisions[0].processingRevision, 2);
      assert.deepEqual(sentExcerpts, ['(text) Initial cited excerpt.', '(text) New cited excerpt.']);
      assert.equal(done.report.findings[0].sourceReferences[0].refKey, 'txt:l1');
    } finally {
      hold.release();
      globalThis.fetch = originalFetch;
      setAiProviderForTests(null);
    }
  });

  await t.test('unavailable, provider rejection, quota and failed-job retry remain isolated from Quality', async () => {
    const deck = await makeDeck();
    setAiProviderForTests('gemini');
    try {
      assert.equal((await state(deck)).status, 'unavailable');
      assert.equal((await request('POST', path(deck), { planVersion: 0 })).status, 503);
      setAiProviderForTests('openai');
      globalThis.fetch = async () => new Response('private provider detail', { status: 429 });
      await enqueue(deck);
      const failed = await until(() => state(deck), (result) => result.status === 'failed');
      assert.match(failed.error, /rate or usage limit/);
      assert.doesNotMatch(JSON.stringify(failed), /private provider detail|adapter-test-credential/);
      const quality = await analyzeSavedPresentation(await saved(deck));
      assert.ok(quality.findings.length);
      globalThis.fetch = async () => vendorResult('{"findings":[{"patch":"untrusted"}]}');
      await enqueue(deck);
      const invalid = await until(() => state(deck), (result) => result.status === 'failed');
      assert.match(invalid.error, /valid advisory/);
      globalThis.fetch = async () => vendorResult();
      await enqueue(deck);
      assert.deepEqual((await until(() => state(deck), (result) => result.status === 'current')).report.findings, []);
      assert.deepEqual((await saved(deck)).qualityReport, quality);
      setAiProviderForTests(null);
      assert.equal((await state(deck)).status, 'stale');
    } finally {
      globalThis.fetch = originalFetch;
      setAiProviderForTests(null);
    }
  });

  await t.test('polling recovers an expired saved lease and enforces the durable attempt ceiling', async () => {
    const deck = await makeDeck();
    await enqueue(deck);
    await until(() => state(deck), (result) => result.status === 'current');
    // Simulate a process leaving the durable row in processing, with an expired lease.
    for (const attempts of [1, 2]) {
      await Presentation.updateOne({ _id: deck._id }, {
        $set: { critiqueStatus: 'processing', critiqueWork: { token: 'crashed', availableAt: new Date(0), attempts } },
        $unset: { critiqueReport: 1 },
      }, { timestamps: false });
      const row = await until(() => saved(deck), (value) => !value.critiqueWork);
      assert.equal(row.critiqueStatus, attempts === 1 ? 'complete' : 'failed');
    }
  });

  await t.test('per-account rate budget bounds repeated paid-review requests', async () => {
    const actor = await createUser('RateBudget');
    const owned = await Project.create({ user: actor._id, name: 'Rate budget deck project' });
    const deck = await makeDeck([], actor, owned._id);
    for (let attempt = 0; attempt < 8; attempt++) {
      assert.ok([200, 202].includes((await request('POST', path(deck), { planVersion: 0 }, actor)).status));
    }
    assert.equal((await request('POST', path(deck), { planVersion: 0 }, actor)).status, 429);
  });
});
