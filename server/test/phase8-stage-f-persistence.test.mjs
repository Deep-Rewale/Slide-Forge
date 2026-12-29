import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';
import { makeStageF } from './stage-f-fixture.mjs';
import { stageEPlan } from './stage-e-fixture.mjs';

test('visualization pins survive checkpoint restore and fence obsolete native workers', { skip: !mongoBinary, timeout: 45_000 }, async (t) => {
  const db = await startStageH(t);
  const fixture = await db.createDeck();
  const { route, plan: original } = fixture;
  const docs = makeStageF({ fileId: String(fixture.file._id), citation: original.slides[0].sourceReferences[0] });
  const slide = docs['native-chart-atlas'].slides[7];
  slide.chartData.source = original.slides[3].chartData.source;
  const before = { ...slide, design: { ...slide.design, visualization: undefined } };
  const baseline = stageEPlan([before], 'Pinned baseline');
  const advanced = stageEPlan([slide], 'Native line with missing data');
  const get = (suffix) => db.request('GET', `${route}${suffix}`);
  const patch = (planVersion, presentationPlan) => db.request('PATCH', route, { planVersion, presentationPlan });
  const post = (suffix, body) => db.request('POST', `${route}${suffix}`, body);
  const ready = () => until(async () => (await get('/status')).data.status, ({ state }) => ['generated', 'failed'].includes(state));

  process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
  t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
  assert.equal((await patch(0, baseline)).status, 200);
  assert.equal((await post('/generate', { planVersion: 1 })).status, 202);
  const older = await ready();
  assert.equal(older.state, 'generated', older.error);
  delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
  assert.equal((await patch(1, advanced)).status, 422);
  assert.equal((await get(`/download?planVersion=1&jobId=${older.artifact.jobId}`)).status, 200);

  process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
  const saved = await patch(1, advanced);
  assert.equal(saved.status, 200, JSON.stringify(saved.error));
  assert.equal((await patch(1, baseline)).status, 409);
  assert.equal((await get(`/download?planVersion=1&jobId=${older.artifact.jobId}`)).status, 409);
  const checkpoint = await post('/versions', { planVersion: 2, name: 'Stage F numeric inputs' });
  assert.equal(checkpoint.status, 201);
  const { default: storage } = await import('../src/services/storageService.js');
  const writeGenerated = storage.writeGenerated;
  const stored = Promise.withResolvers(), publish = Promise.withResolvers();
  storage.writeGenerated = async (...args) => {
    const result = await writeGenerated(...args);
    stored.resolve(result);
    await publish.promise;
    return result;
  };
  let discardedPath;
  try {
    assert.equal((await post('/generate', { planVersion: 2 })).status, 202);
    discardedPath = await Promise.race([stored.promise, delay(7500, null, { ref: false })]);
    assert.ok(discardedPath, 'Worker reached storage');
    assert.equal((await patch(2, baseline)).status, 200);
  } finally {
    storage.writeGenerated = writeGenerated;
    publish.resolve();
  }
  await until(async () => {
    try { await storage.read(discardedPath, 4 * 1024 * 1024); return false; }
    catch (error) { return error.code === 'ENOENT'; }
  }, Boolean);
  assert.equal((await get('/download?planVersion=2')).status, 409);
  delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
  assert.equal((await post(`/versions/${checkpoint.data.version.id}/restore`, { planVersion: 3, confirmed: true })).status, 200);
  const after = (await get('')).data.presentation;
  assert.deepEqual(after.plan.slides[0].design, saved.data.presentation.plan.slides[0].design);
  assert.deepEqual(after.plan.slides[0].chartData.series, slide.chartData.series);
  assert.equal((await post('/generate', { planVersion: 4 })).status, 202);
  const current = await ready();
  assert.equal(current.state, 'generated', current.error);
  assert.notEqual(current.artifact.designConfiguration, older.artifact.designConfiguration);
  await db.DocumentContent.updateOne({ _id: fixture.document._id }, { $inc: { processingRevision: 1 } });
  assert.equal((await get('/status')).data.status.state, 'stale');
});
