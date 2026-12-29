import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { utimes } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';

const serverRoot = fileURLToPath(new URL('..', import.meta.url));
const command = promisify(execFile);
const due = () => ({ attempts: 1, token: randomUUID(), availableAt: new Date(Date.now() - 1000) });

test('Stage I restart replays expired review/render leases and configuration changes stale bindings', {
  skip: !mongoBinary, timeout: 65_000,
}, async (t) => {
  const { createDeck, request, Presentation, stopWorkers, storage, owner } = await startStageH(t);
  const editable = await createDeck();
  const independent = await createDeck();
  const post = (route, data) => request('POST', route, data);
  const get = (route) => request('GET', route);
  const rowFor = (deck) => Presentation.findById(deck._id)
    .select('+critiqueStatus +critiqueReport +critiqueJob +refinementStatus +refinementProposal +refinementJob +exportArtifact').lean();
  const waitQuality = (get, route) => until(() => get(`${route}/quality`), ({ data }) => data?.quality?.status === 'current');
  const waitCritique = (get, route) => until(() => get(`${route}/quality/critique`), ({ data }) => data?.critique?.status === 'current');
  const waitExport = (get, route) => until(() => get(`${route}/status`), ({ data }) => data?.status?.state === 'generated');
  const waitRefinement = (get, route) => until(() => get(`${route}/quality/refinements`), ({ data }) =>
    ['ready', 'failed'].includes(data?.refinement?.latest?.status));

  const plan = structuredClone(editable.plan);
  Object.assign(plan.slides[1], { title: 'Overview', subtitle: '', bodyContent: 'North reached 120.' });
  delete plan.slides[1].textPlacement;
  assert.equal((await request('PATCH', editable.route, { planVersion: 0, presentationPlan: plan })).status, 200);
  const { data: { version } } = await post(`${editable.route}/versions`, { planVersion: 1, name: 'Persistent revision' });
  await post(`${editable.route}/quality/analyze`, {});
  const analyzed = await waitQuality(get, editable.route);
  await post(`${editable.route}/quality/critique`, { planVersion: 1 });
  const { data: { critique: { report } } } = await waitCritique(get, editable.route);
  const finding = report.findings.find(({ scope }) => scope === 'slide');
  assert.equal((await post(`${editable.route}/quality/refinements`, {
    planVersion: 1, critiqueAnalyzedAt: report.analyzedAt, findingId: finding.id,
  })).status, 202);
  assert.equal((await waitRefinement(get, editable.route)).data.refinement.latest.status, 'ready');
  await post(`${editable.route}/generate`, { planVersion: 1 });
  const rendered = (await waitExport(get, editable.route)).data.status.artifact;
  await post(`${independent.route}/quality/critique`, { planVersion: 0 });
  await waitCritique(get, independent.route);
  await stopWorkers();

  // Seed persisted snapshots at the original lease's interruption point.
  const original = await rowFor(editable.deck);
  const { artifactId: _id, generatedAt: _at, sha256: _checksum, ...binding } = original.exportArtifact;
  const nextExport = { ...binding, jobId: randomUUID() };
  await Presentation.updateOne({ _id: editable.deck._id }, { $set: {
    qualityStatus: 'processing', qualityWork: due(), refinementStatus: 'processing', refinementWork: due(),
    status: 'generating', generationStatus: 'generating', exportJob: nextExport, work: due(),
  }, $unset: { qualityReport: 1, refinementProposal: 1 } });
  await Presentation.updateOne({ _id: independent.deck._id }, { $set: {
    critiqueStatus: 'processing', critiqueWork: due(),
  }, $unset: { critiqueReport: 1 } });

  let child;
  let output;
  async function shutdown() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exit = once(child, 'exit');
    child.kill();
    await exit;
  }
  async function boot(extra = {}) {
    const probe = net.createServer().listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const origin = `http://127.0.0.1:${port}`;
    output = '';
    child = spawn(process.execPath, ['src/server.js'], { cwd: serverRoot,
      env: { ...process.env, PORT: String(port), ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output = (output + chunk).slice(-8192); });
    const childGet = (route) => request('GET', route, undefined, owner, origin);
    await until(async () => {
      if (child.exitCode !== null) assert.fail(`Restart exited: ${output}`);
      try { return await childGet('/health/ready'); } catch { return null; }
    }, (response) => response?.status === 200);
    return childGet;
  }

  try {
    const restarted = await boot();
    const [quality, critique, refinement, exported] = await Promise.all([
      waitQuality(restarted, editable.route), waitCritique(restarted, independent.route),
      waitRefinement(restarted, editable.route), waitExport(restarted, editable.route),
    ]);
    assert.equal(quality.data.quality.report.presentationVersion, analyzed.data.quality.report.presentationVersion);
    assert.equal(critique.data.critique.report.presentationVersion, 0);
    assert.equal(refinement.data.refinement.latest.status, 'ready');
    assert.equal(exported.data.status.artifact.jobId, nextExport.jobId);
    assert.notEqual(exported.data.status.artifact.artifactId, rendered.artifactId);
    const record = (await restarted(editable.route)).data.presentation;
    const history = (await restarted(`${editable.route}/versions`)).data.versions;
    assert.equal(history[0].id, version.id);
    assert.equal(record.planVersion, 1);
    assert.deepEqual(record.plan, original.plan);
    assert.equal((await restarted(`${editable.route}/download`)).status, 200);

    // Dry run and apply retention against this isolated test database.
    const old = new Date(Date.now() - 100 * 86_400_000);
    const key = (await rowFor(editable.deck)).generatedFilePath;
    await utimes(path.join(storage, key), old, old);
    const aging = await post(`${editable.route}/versions`, { planVersion: 1, name: 'Will expire' });
    const expiredId = aging.data.version.id;
    await Presentation.collection.updateOne({ _id: editable.deck._id, 'versionHistory.id': expiredId },
      { $set: { 'versionHistory.$.createdAt': old.toISOString() } });
    const cleanup = (args) => command(process.execPath, ['scripts/storage-cleanup.mjs', ...args], { cwd: serverRoot, env: process.env });
    assert.match((await cleanup([])).stdout, /1 histories with expired checkpoints/);
    assert.equal(await Presentation.collection.countDocuments({ _id: editable.deck._id, 'versionHistory.id': expiredId }), 1);
    await cleanup(['--apply']);
    assert.equal(await Presentation.collection.countDocuments({ _id: editable.deck._id, 'versionHistory.id': expiredId }), 0);
    assert.equal((await restarted(`${editable.route}/versions/${version.id}`)).status, 200);
    assert.equal((await restarted(`${editable.route}/download`)).status, 200, 'cleanup preserves the currently referenced artifact');
    await shutdown();

    const changed = await boot({ AI_MODEL: 'mock-stage-i-config-fixture', MAX_TABLE_ROWS_PER_SLIDE: '7' });
    assert.equal((await changed(`${editable.route}/quality`)).data.quality.status, 'stale');
    assert.equal((await changed(`${editable.route}/quality/critique`)).data.critique.status, 'stale');
    assert.equal((await changed(`${editable.route}/quality/refinements`)).data.refinement.latest.status, 'stale');
    assert.equal((await changed(`${editable.route}/status`)).data.status.state, 'stale');
    assert.equal((await changed(`${editable.route}/download`)).status, 409);
    assert.equal((await changed(editable.route)).data.presentation.planVersion, 1);
    await shutdown();

    // Drop the original application's Mongo connection and confirm it fails
    // closed through the HTTP boundary, then returns the same saved revision.
    const { default: mongoose } = await import('mongoose');
    await mongoose.disconnect();
    try {
      assert.equal((await get('/health/ready')).status, 503);
      assert.equal((await get(editable.route)).status, 503);
    } finally {
      await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
    }
    assert.equal((await get('/health/ready')).status, 200);
    assert.deepEqual((await get(editable.route)).data.presentation.plan, original.plan);
    assert.equal((await get(`${editable.route}/versions/${version.id}`)).status, 200);
  } finally {
    await shutdown();
  }
});
