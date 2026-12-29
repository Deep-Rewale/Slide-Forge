import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { makeFixPlan } from './quality-fix-fixtures.mjs';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

test('Stage G owner-scoped refinement with durable proposals and atomic apply', { skip: !binary, timeout: 90_000 }, async (t) => {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongo = await MongoMemoryServer.create({ binary: { systemBinary: binary } });
  Object.assign(process.env, { NODE_ENV: 'test', AI_PROVIDER: 'mock', OPENAI_API_KEY: 'fixture-key',
    AI_API_KEY: '', GEMINI_API_KEY: '', LOG_LEVEL: 'error', MONGODB_URI: mongo.getUri() });
  const { default: app } = await import('../src/app.js');
  const { default: env } = await import('../src/config/env.js');
  const { default: mongoose } = await import('mongoose');
  const { default: User } = await import('../src/models/User.js');
  const { default: Project } = await import('../src/models/Project.js');
  const { default: Presentation } = await import('../src/models/Presentation.js');
  const { default: UploadedFile } = await import('../src/models/UploadedFile.js');
  const { default: DocumentContent } = await import('../src/models/DocumentContent.js');
  const { signAccessToken } = await import('../src/services/tokenService.js');
  const { startWorkPolling } = await import('../src/services/durableWork.js');
  const { editedPlanSchema } = await import('../src/validators/planEditingSchemas.js');
  const { getCritiqueState, requestCritique } = await import('../src/services/presentation/quality/critiqueService.js');
  const { getRefinement, requestRefinement, runRefinement } = await import('../src/services/presentation/quality/refinementService.js');
  const { setAiProviderForTests } = await import('../src/services/ai/aiProvider.js');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const stop = startWorkPolling();
  const fetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = fetch;
    await new Promise((resolve) => server.close(resolve));
    await stop();
    await mongoose.disconnect();
    await mongo.stop();
  });

  const createUser = (name) => User.create({ name, email: `${name}@example.test`, passwordHash: 'fixture' });
  const owner = await createUser('Owner');
  const stranger = await createUser('Stranger');
  const project = await Project.create({ user: owner._id, name: 'Refinement fixtures' });
  const userId = String(owner._id);
  async function http(method, endpoint, body, actor = owner) {
    const headers = actor ? { Cookie: `${env.jwt.cookieName}=${signAccessToken({ id: String(actor._id), role: actor.role })}` } : {};
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${endpoint}`, {
      method, headers, body: body && JSON.stringify(body),
    });
    return { status: res.status, ...await res.json() };
  }
  const deckPath = (deck) => `/presentations/${deck._id}`;
  const path = (deck) => `${deckPath(deck)}/quality/refinements`;
  const saved = (deck) => Presentation.findById(deck._id)
    .select('+refinementStatus +refinementJob +refinementWork +refinementProposal +critiqueJob +qualityReport').lean();
  const state = (deck, id) => getRefinement(userId, deck._id, id);
  const crit = (deck) => getCritiqueState(userId, deck._id);
  const queue = (deck, input) => requestRefinement(userId, deck._id, input);
  const apply = (deck, id, data = { planVersion: 0, confirmed: true }) => http('POST', `${path(deck)}/${id}/apply`, data);
  async function until(read, predicate) {
    for (let turn = 0; turn < 200; turn += 1) {
      const value = await read();
      if (predicate(value)) return value;
      await delay(30);
    }
    assert.fail('Timed out waiting for the durable state.');
  }
  async function makeDeck({ source = false } = {}) {
    const plan = makeFixPlan();
    for (const slide of plan.slides) slide.sourceReferences = [];
    plan.slides[0].bodyContent = '';
    delete plan.slides[3].chartData;
    Object.assign(plan.slides[1], { title: 'Overview', subtitle: '', bodyContent: 'Acme may save $1.2M by 2027.' });
    let sources = [];
    if (source) {
      const file = await UploadedFile.create({ project: project._id, originalName: 'results.txt', storedName: 'fixture.txt',
        extension: 'txt', mimeType: 'text/plain', size: 15, storagePath: 'fixture/result.txt', processingStatus: 'processed' });
      const locator = { format: 'txt', line: 1 };
      await DocumentContent.create({ file: file._id, project: project._id, fileType: 'txt', fileName: 'results.txt', processingRevision: 1,
        sourceReferences: [locator], textBlocks: [{ source: locator, type: 'text', text: 'Acme may save $1.2M by 2027.' }] });
      sources = [file._id];
      plan.slides[1].sourceReferences = [{ fileId: String(file._id), refKey: 'txt:l1' }];
    }
    return Presentation.create({ title: plan.title, owner: owner._id, project: project._id, sourceFiles: sources,
      visualStyle: 'professional', status: 'generated', generatedPlanVersion: 0, generatedFilePath: 'generated/fixture.pptx',
      generationStatus: 'generated', plan: editedPlanSchema.parse(plan) });
  }
  async function makeCritique(deck, planVersion = 0) {
    await requestCritique(userId, deck._id, { planVersion });
    const { report } = await until(() => crit(deck), (value) => value.status === 'current');
    return { planVersion, critiqueAnalyzedAt: report.analyzedAt,
      findingId: report.findings.find(({ scope }) => scope === 'slide').id, report };
  }
  const payload = ({ report: _report, ...input }) => input;
  const ready = (deck, id) => until(() => state(deck, id), ({ latest }) => latest.status === 'ready' || latest.status === 'failed')
    .then(({ latest }) => { assert.equal(latest.status, 'ready', latest.error); return latest.proposal; });

  await t.test('strict/authenticated request, owner eligibility, deduped generation, read-only review and atomic explicit apply', async () => {
    const deck = await makeDeck({ source: true });
    const before = await saved(deck);
    const input = await makeCritique(deck);
    const reviewInput = payload(input);
    assert.equal((await http('GET', path(deck), undefined, null)).status, 401);
    assert.equal((await http('GET', path(deck), undefined, stranger)).status, 404);
    assert.equal((await http('POST', path(deck), { ...reviewInput, title: 'new' })).status, 400);
    assert.equal((await http('POST', path(deck), { ...reviewInput, planVersion: 1 })).status, 409);
    assert.equal((await http('POST', path(deck), { ...reviewInput, findingId: `ai-${'f'.repeat(20)}` })).status, 422);
    assert.equal((await http('POST', path(deck), { ...reviewInput, findingId: input.report.findings.find(({ scope }) => scope === 'presentation').id })).status, 422);
    assert.deepEqual((await state(deck)).eligibleFindingIds, [input.findingId]);
    const responses = await Promise.all([1, 2].map(() => http('POST', path(deck), reviewInput)));
    assert.ok(responses.every(({ status }) => [200, 202].includes(status)), JSON.stringify(responses));
    assert.equal(responses.filter(({ data }) => !data.refinement.deduplicated).length, 1);
    const id = responses[0].data.refinement.latest.id;
    const proposal = await ready(deck, id);
    assert.equal((await http('GET', `${path(deck)}/${id}/status`)).data.refinement.latest.proposal, null);
    assert.equal((await http('GET', `${path(deck)}/${id}`, undefined, stranger)).status, 404);
    assert.equal((await http('GET', `${path(deck)}/${randomUUID()}`)).status, 404);
    assert.equal((await http('GET', `${path(deck)}/${id}`)).data.refinement.latest.proposal.operation.proposed, proposal.operation.proposed);
    assert.deepEqual((await saved(deck)).plan, before.plan);
    assert.deepEqual((await saved(deck)).updatedAt, before.updatedAt);
    assert.equal((await apply(deck, id, { planVersion: 0, confirmed: false })).status, 400);
    assert.equal((await apply(deck, id, { planVersion: 0, confirmed: true, proposed: 'injected' })).status, 400);
    const attempts = await Promise.all([apply(deck, id), apply(deck, id)]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409], JSON.stringify(attempts));
    const updated = attempts.find(({ status }) => status === 200).data;
    assert.equal(updated.presentation.planVersion, 1);
    assert.equal(updated.presentation.generation.stale, true);
    assert.equal(updated.quality.status, 'queued');
    assert.deepEqual(updated.presentation.plan, { ...before.plan,
      slides: before.plan.slides.with(1, { ...before.plan.slides[1], title: proposal.operation.proposed }) });
    assert.equal((await state(deck, id)).latest.status, 'applied');
    assert.equal((await crit(deck)).status, 'stale');
    await until(() => saved(deck), (row) => row.qualityReport?.presentationVersion === 1);
    const oldPlanSave = await http('PATCH', deckPath(deck), { planVersion: 1, presentationPlan: before.plan });
    assert.equal(oldPlanSave.status, 200, JSON.stringify(oldPlanSave));
    assert.deepEqual((await saved(deck)).plan, before.plan);
    const redo = await http('PATCH', deckPath(deck), { planVersion: 2, presentationPlan: updated.presentation.plan });
    assert.equal(redo.status, 200, JSON.stringify(redo));
    assert.deepEqual((await saved(deck)).plan, updated.presentation.plan);
  });

  await t.test('rejection, expiry, unavailable configuration and bounded replacement', async () => {
    const deck = await makeDeck();
    const input = payload(await makeCritique(deck));
    const { latest } = await queue(deck, input);
    await ready(deck, latest.id);
    assert.equal((await http('POST', `${path(deck)}/${latest.id}/reject`, { planVersion: 0 }, stranger)).status, 404);
    assert.equal((await http('POST', `${path(deck)}/${latest.id}/reject`, { planVersion: 0 })).data.refinement.status, 'rejected');
    assert.equal((await apply(deck, latest.id)).status, 409);
    const next = (await queue(deck, input)).latest;
    await ready(deck, next.id);
    await Presentation.updateOne({ _id: deck._id }, { $set: { 'refinementJob.expiresAt': new Date(0) } }, { timestamps: false });
    assert.equal((await state(deck, next.id)).latest.status, 'expired');
    assert.equal((await apply(deck, next.id)).status, 410);
    setAiProviderForTests('gemini');
    try {
      assert.equal((await state(deck)).providerAvailable, false);
      await assert.rejects(queue(deck, input), { statusCode: 503 });
    } finally { setAiProviderForTests(null); }
    assert.equal((await saved(deck)).planVersion, 0);
  });

  await t.test('claimed work cannot publish across an editor save or a source revision', async (sub) => {
    const output = (text) => Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(text) } }] });
    for (const event of ['edit', 'source']) {
      await sub.test(event, async () => {
        const entered = Promise.withResolvers();
        const release = Promise.withResolvers();
        const finding = {
          category: 'clarity', topic: 'weak-message', severity: 'info', scope: 'slide', slideNumber: 2,
          title: 'Clarify headline', explanation: 'Move a detail to the headline.', suggestion: 'Clarify the topic.',
          confidence: 'moderate', evidenceIds: ['e2-body'], sourceIds: [],
        };
        setAiProviderForTests('openai');
        let paid = 0;
        globalThis.fetch = async (_url, { body }) => {
          const params = JSON.parse(body);
          if (params.messages[0].content.startsWith('# schema: presentation-critique')) return output({ findings: [finding] });
          if (++paid === 1) {
            entered.resolve();
            await release.promise;
          }
          return output({ kind: 'replace-slide-title', slideNumber: 2, optionId: 'body', reason: 'state-topic' });
        };
        try {
          const deck = await makeDeck({ source: event === 'source' });
          const input = payload(await makeCritique(deck));
          const { latest } = await queue(deck, input);
          await entered.promise;
          const old = await saved(deck);
          assert.equal((await state(deck)).latest.status, 'processing');
          if (event === 'edit') {
            const result = await http('PATCH', deckPath(deck), { planVersion: 0, theme: 'minimal' });
            assert.equal(result.status, 200, JSON.stringify(result));
          } else {
            await Presentation.updateOne({ _id: deck._id }, { $inc: { qualitySourceEpoch: 1 } }, { timestamps: false });
            await DocumentContent.updateOne({ file: deck.sourceFiles[0] }, { $inc: { processingRevision: 1 } });
          }
          assert.equal((await state(deck)).latest.status, 'stale');
          assert.equal((await apply(deck, latest.id)).status, 409);
          const replacement = (await queue(deck, payload(await makeCritique(deck, event === 'edit' ? 1 : 0)))).latest;
          assert.notEqual(replacement.id, latest.id);
          await runRefinement(old, { _id: old._id, 'refinementJob.id': old.refinementJob.id, 'refinementWork.token': old.refinementWork.token });
          assert.equal((await saved(deck)).refinementJob.id, replacement.id);
          release.resolve();
          await ready(deck, replacement.id);
          assert.equal(paid, 2);
          assert.equal((await saved(deck)).plan.slides[1].title, 'Overview');
        } finally {
          release.resolve();
          globalThis.fetch = fetch;
          setAiProviderForTests(null);
        }
      });
    }
  });

  await t.test('restart polling recovers expired claims; attempt ceiling returns a retryable failure', async () => {
    const deck = await makeDeck();
    const input = payload(await makeCritique(deck));
    const { latest } = await queue(deck, input);
    await ready(deck, latest.id);
    for (const attempts of [1, 2]) {
      await Presentation.updateOne({ _id: deck._id }, {
        $set: { refinementStatus: 'processing', refinementWork: { token: 'previous-worker', availableAt: new Date(0), attempts } },
        $unset: { refinementProposal: 1 },
      }, { timestamps: false });
      const result = await until(() => saved(deck), (row) => !row.refinementWork);
      assert.equal(result.refinementStatus, attempts === 1 ? 'ready' : 'failed');
    }
    await ready(deck, (await queue(deck, input)).latest.id);
  });

  await t.test('per-account request limiter applies before spending provider tokens', async () => {
    const actor = await createUser('RateBudget');
    const owned = await Project.create({ user: actor._id, name: 'Quota' });
    const deck = await Presentation.create({ title: 'Rate limit', owner: actor._id, project: owned._id, plan: null });
    const body = { planVersion: 0, critiqueAnalyzedAt: new Date().toISOString(), findingId: `ai-${'1'.repeat(20)}` };
    for (let count = 0; count < 6; count++) assert.equal((await http('POST', path(deck), body, actor)).status, 409);
    assert.equal((await http('POST', path(deck), body, actor)).status, 429);
  });
});
