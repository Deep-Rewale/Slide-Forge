import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';
import { makePremiumPlan } from './stage-d-fixture.mjs';

function planFor(theme, { file, plan: baseline }) {
  const plan = makePremiumPlan(theme, { fileId: String(file._id), citation: baseline.slides[0].sourceReferences[0] });
  for (const slide of plan.slides) {
    for (const data of [slide.chartData, slide.tableData]) {
      if (data) data.source = baseline.slides[3].chartData.source;
    }
  }
  return plan;
}

test('premium design revisions retain checkpoints, source fences and old export protection',
  { skip: !mongoBinary, timeout: 45_000 }, async (t) => {
    const { createDeck, request, Presentation, DocumentContent } = await startStageH(t);
    const fixture = await createDeck();
    const { route, deck } = fixture;
    const premium = planFor('boardroom', fixture);
    const get = (suffix = '') => request('GET', `${route}${suffix}`);
    const write = (version, presentationPlan) => request('PATCH', route, { planVersion: version, presentationPlan });
    const named = (planVersion, name) => request('POST', `${route}/versions`, { planVersion, name });
    const restore = (planVersion, id) => request('POST', `${route}/versions/${id}/restore`, { planVersion, confirmed: true });
    const generate = (planVersion) => request('POST', `${route}/generate`, { planVersion });
    const generated = () => until(async () => (await get('/status')).data.status, ({ state }) => state === 'generated');
    const old = await named(0, 'Legacy');
    assert.equal(old.status, 201);
    assert.equal((await generate(0)).status, 202);
    const oldFile = await generated();
    assert.equal(oldFile.artifact.designConfiguration, undefined);

    delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    assert.equal((await write(0, premium)).status, 422);
    assert.equal((await get(`/download?planVersion=0&jobId=${oldFile.artifact.jobId}`)).status, 200);
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    const malformed = structuredClone(premium);
    malformed.slides[0].design.theme.version = 99;
    assert.equal((await write(0, malformed)).status, 400);
    const saved = await write(0, premium);
    assert.equal(saved.status, 200, JSON.stringify(saved.error));
    const pin = saved.data.presentation.plan.slides[0].design;
    const snapshot = await named(1, 'Versioned design');
    assert.equal(snapshot.status, 201);
    assert.equal((await get('/download?planVersion=0')).status, 409);
    assert.equal((await generate(1)).status, 202);
    const first = (await generated()).artifact;
    assert.match(first.designConfiguration, /^[a-f0-9]{64}$/);

    const other = await createDeck();
    assert.equal((await request('PATCH', other.route, { planVersion: 0, presentationPlan: planFor('cinematic', other) })).status, 200);
    assert.equal((await request('POST', `${other.route}/generate`, { planVersion: 1 })).status, 202);
    await until(async () => (await request('GET', `${other.route}/status`)).data.status, ({ state }) => state === 'generated');
    await DocumentContent.updateOne({ _id: other.document._id }, { $inc: { processingRevision: 1 } });
    assert.equal((await request('GET', `${other.route}/status`)).data.status.state, 'stale');
    assert.equal((await request('GET', `${other.route}/download?planVersion=1`)).status, 409);
    assert.equal((await get(`/download?planVersion=1&jobId=${first.jobId}`)).status, 200);

    const next = { ...premium, title: 'Revised review brief' };
    assert.equal((await write(1, next)).status, 200);
    const { default: storage } = await import('../src/services/storageService.js');
    const store = storage.writeGenerated;
    const stored = Promise.withResolvers();
    const publication = Promise.withResolvers();
    storage.writeGenerated = async (...args) => {
      const key = await store(...args);
      stored.resolve(key);
      await publication.promise;
      return key;
    };
    let discardedPath;
    try {
      assert.equal((await generate(2)).status, 202);
      discardedPath = await Promise.race([stored.promise, delay(7500, null, { ref: false })]);
      assert.ok(discardedPath, 'PowerPoint worker reached storage');
      const layout = structuredClone(next);
      layout.slides[0].design.layout.id = 'boardroom-reading';
      const switched = await write(2, layout);
      assert.equal(switched.status, 200, JSON.stringify(switched.error));
      assert.equal(switched.data.presentation.plan.slides[0].design.slideId, pin.slideId);
    } finally {
      storage.writeGenerated = store;
      publication.resolve();
    }
    await until(async () => {
      try { await storage.read(discardedPath, 4 * 1024 * 1024); return false; } catch (error) { return error.code === 'ENOENT'; }
    }, Boolean);
    assert.equal((await get('/download?planVersion=2')).status, 409);

    delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
    assert.equal((await restore(3, snapshot.data.version.id)).status, 200);
    const back = (await get()).data.presentation;
    assert.deepEqual(back.plan.slides.map(({ design }) => design), saved.data.presentation.plan.slides.map(({ design }) => design));
    assert.equal((await generate(4)).status, 202);
    assert.equal((await generated()).artifact.designConfiguration, first.designConfiguration);
    assert.ok((await get('/versions')).data.versions.some(({ reason }) => reason === 'before-restore'));
    assert.equal((await restore(4, old.data.version.id)).status, 200);
    assert.equal((await get()).data.presentation.plan.slides.some(({ design }) => design), false);
    assert.equal((await generate(5)).status, 202);
    assert.equal((await generated()).artifact.designConfiguration, undefined);
    assert.ok(await Presentation.exists({ _id: deck._id, planVersion: 5 }));
  });
