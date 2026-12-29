import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { makeStageCPlan } from './stage-c-fixture.mjs';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';

test('pinned and legacy plans share verified checkpoints, freshness and the Stage H write fence',
  { timeout: 45_000, skip: !mongoBinary }, async (t) => {
    const { createDeck, Presentation, request } = await startStageH(t);
    const { deck, route, plan: legacy, file } = await createDeck();
    const plan = makeStageCPlan({ fileId: String(file._id), citation: legacy.slides[0].sourceReferences[0] });
    for (const slide of plan.slides.filter(({ chartData }) => chartData)) {
      slide.chartData.source = legacy.slides[3].chartData.source;
      slide.tableData.source = legacy.slides[3].chartData.source;
    }
    const get = (suffix = '') => request('GET', `${route}${suffix}`);
    const patch = (planVersion, presentationPlan) => request('PATCH', route, { planVersion, presentationPlan });
    const generate = (planVersion) => request('POST', `${route}/generate`, { planVersion });
    const exported = () => until(async () => (await get('/status')).data.status, ({ state }) => state === 'generated');
    const current = async () => (await get()).data.presentation;
    const nameVersion = (planVersion, name) => request('POST', `${route}/versions`, { planVersion, name });
    const restore = (planVersion, id) => request('POST', `${route}/versions/${id}/restore`, { planVersion, confirmed: true });
    const { data: { version: legacyVersion } } = await nameVersion(0, 'Legacy saved plan');
    assert.equal((await generate(0)).status, 202);
    const baseline = await exported();
    assert.equal(baseline.artifact.designConfiguration, undefined);
    assert.equal((await get('/download?planVersion=0')).status, 200);

    delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    assert.equal((await patch(0, plan)).status, 422);
    assert.equal((await get('/download?planVersion=0')).status, 200);
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    const incompatible = structuredClone(plan);
    incompatible.slides[0].textPlacement = { title: { x: .3, y: .5, w: .4, h: .2 } };
    const denied = await patch(0, incompatible);
    assert.equal(denied.status, 422);
    assert.match(denied.error.message, /placement/);
    const optedIn = await patch(0, plan);
    assert.equal(optedIn.status, 200, JSON.stringify(optedIn.error));
    assert.equal((await get('/download?planVersion=0')).status, 409);
    const { data: { version } } = await nameVersion(1, 'Pinned fixtures');
    const saved = await current();
    assert.deepEqual(saved.plan.slides.map(({ design }) => design), plan.slides.map(({ design }) => design));
    const persisted = await get(`/versions/${version.id}`);
    assert.equal(persisted.data.version.plan.slides[0].design.layout.version, 1);
    assert.equal((await get(`/versions/${legacyVersion.id}`)).data.version.plan.slides[0].design, undefined);
    assert.equal((await generate(1)).status, 202);
    const first = await exported();
    assert.match(first.artifact.designConfiguration, /^[a-f0-9]{64}$/);
    assert.equal(first.artifact.versionId, version.id);
    assert.equal((await get(`/download?planVersion=1&jobId=${first.artifact.jobId}`)).status, 200);

    // Check a fresh module/process against the persisted database with opt-in off.
    const { stdout, stderr, status } = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import mongoose from './node_modules/mongoose/index.js';
      import Presentation from './src/models/Presentation.js';
      import { loadCheckpoint } from './src/services/presentation/presentationSnapshots.js';
      import { resolveDesignSlide } from './src/services/presentation/design/resolveSlide.js';
      await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
      const row = await Presentation.findById(process.argv[1]).lean();
      const snapshot = await loadCheckpoint(row, process.argv[2]);
      process.stdout.write(resolveDesignSlide(snapshot.plan.slides[0], snapshot.plan).layout.id);
      await mongoose.disconnect();
    `, String(deck._id), version.id], { cwd: new URL('../', import.meta.url),
      env: { ...process.env, SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES: '0' }, encoding: 'utf8', timeout: 10_000 });
    assert.equal(status, 0, stderr);
    assert.equal(stdout, 'full-bleed-hero');

    const reordered = structuredClone(saved.plan);
    [reordered.slides[0], reordered.slides[1]] = [reordered.slides[1], reordered.slides[0]];
    reordered.slides[1].title = 'Making more room for repair';
    reordered.slides[1].design.layout.id = 'quiet-intertitle';
    delete reordered.slides[1].design.asset;
    delete reordered.slides[1].design.continuity;
    assert.equal((await patch(1, reordered)).status, 200);
    const comparison = (await get(`/versions/${version.id}`)).data.comparison;
    assert.ok(comparison.changed.some(({ basis, categories, reordered: moved }) =>
      basis === 'slide-id' && categories.includes('layout') && moved));
    assert.equal((await generate(2)).status, 202);
    const switched = await exported();
    assert.notEqual(switched.artifact.designConfiguration, first.artifact.designConfiguration);

    delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
    const storage = (await import('../src/services/storageService.js')).default;
    const write = storage.writeGenerated;
    const written = Promise.withResolvers();
    const resume = Promise.withResolvers();
    storage.writeGenerated = async (...args) => {
      const path = await write(...args);
      written.resolve(path);
      await resume.promise;
      return path;
    };
    let obsolete;
    try {
      assert.equal((await patch(2, { ...reordered, title: 'Edited after rollout disabled' })).status, 200);
      assert.equal((await generate(3)).status, 202);
      obsolete = await Promise.race([written.promise, delay(8000, null, { ref: false })]);
      assert.ok(obsolete, 'export reached storage');
      assert.equal((await patch(3, { ...reordered, title: 'Latest editor save' })).status, 200);
    } finally {
      storage.writeGenerated = write;
      resume.resolve();
    }
    await until(async () => {
      try { await storage.read(obsolete, 3 * 1024 * 1024); return false; } catch (error) { return error.code === 'ENOENT'; }
    }, Boolean);
    assert.equal((await get('/download')).status, 409);
    assert.equal((await restore(4, version.id)).status, 200);
    assert.deepEqual((await current()).plan.slides.map(({ design }) => design), saved.plan.slides.map(({ design }) => design));
    assert.ok((await get('/versions')).data.versions.some(({ reason }) => reason === 'before-restore'));
    assert.equal((await restore(5, legacyVersion.id)).status, 200);
    assert.equal((await current()).plan.slides.some(({ design }) => design), false);
    assert.equal((await generate(6)).status, 202);
    assert.equal((await exported()).artifact.designConfiguration, undefined);
    assert.equal((await get('/download?planVersion=6')).status, 200);
    assert.ok(await Presentation.exists({ _id: deck._id, planVersion: 6 }));
  });
