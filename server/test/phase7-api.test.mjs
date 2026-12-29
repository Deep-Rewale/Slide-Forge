import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

const SECRET = 'SECRET_SOURCE_TEXT_MUST_NOT_LEAK';

test('Phase 7 Stage C: quality API authorization, jobs and freshness', { skip: !binary, timeout: 90_000 }, async (t) => {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const instance = await MongoMemoryServer.create({ binary: { systemBinary: binary } });

  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.TRUST_PROXY = '';
  process.env.STORAGE_PROVIDER = 'local';
  process.env.AI_PROVIDER = 'mock';
  process.env.LOG_LEVEL = 'error';
  process.env.MONGODB_URI = instance.getUri('slideforge_quality_api');
  process.env.UPLOAD_STORAGE_PATH = await fs.mkdtemp(path.join(os.tmpdir(), 'slideforge-quality-api-'));

  const { default: app } = await import('../src/app.js');
  const { default: env } = await import('../src/config/env.js');
  const { default: mongoose } = await import('mongoose');
  const { signAccessToken } = await import('../src/services/tokenService.js');
  const { default: User } = await import('../src/models/User.js');
  const { default: Project } = await import('../src/models/Project.js');
  const { default: Presentation } = await import('../src/models/Presentation.js');
  const { default: DocumentContent } = await import('../src/models/DocumentContent.js');
  const { startQualityAnalysis } = await import('../src/services/presentation/quality/qualityService.js');
  const { qualityAnalysisVersion } = await import('../src/services/presentation/quality/qualityEngine.js');

  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await instance.stop();
    await fs.rm(process.env.UPLOAD_STORAGE_PATH, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}/api`;
  const id = () => new mongoose.Types.ObjectId();
  const request = async (method, suffix, cookie, body) => {
    const res = await fetch(`${base}${suffix}`, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    let json = null;
    try { json = await res.json(); } catch { /* non-JSON error body */ }
    return { status: res.status, json, text: JSON.stringify(json) };
  };
  const cookieFor = (user) => `${env.jwt.cookieName}=${signAccessToken({ id: String(user._id), role: user.role })}`;

  const owner = await User.create({ name: 'Quality Owner', email: 'quality-owner@example.test', passwordHash: 'fixture' });
  const stranger = await User.create({ name: 'Quality Stranger', email: 'quality-stranger@example.test', passwordHash: 'fixture' });
  const ownerCookie = cookieFor(owner);
  const strangerCookie = cookieFor(stranger);

  const plan = (fileId) => ({
    title: 'Quality API deck',
    slides: [
      { slideNumber: 1, type: 'title', title: 'Quarterly review', subtitle: 'Stage C', keyPoints: [], speakerNotes: '', sourceReferences: [] },
      { slideNumber: 2, type: 'text', title: 'Delivery', subtitle: '', bodyContent: 'Milestones landed on time.', keyPoints: ['Two releases shipped'], speakerNotes: '', sourceReferences: [] },
      { slideNumber: 3, type: 'table', title: 'Monthly counts', subtitle: '', bodyContent: '', keyPoints: [], speakerNotes: '', sourceReferences: fileId ? [{ fileId, format: 'csv' }] : [] },
    ],
  });

  async function makeDeck({ title, withSource = true, withPlan = true, generated = false }) {
    const project = await Project.create({ user: owner._id, name: `${title} project` });
    const fileId = withSource ? id() : null;
    if (withSource) {
      await DocumentContent.create({
        project: project._id, file: fileId, fileName: 'monthly.csv', fileType: 'csv', processingRevision: 1,
        tables: [{ header: ['Month', 'Count'], rows: [['Jan', '2'], ['Feb', SECRET]] }],
      });
    }
    const deck = await Presentation.create({
      project: project._id, owner: owner._id, title, status: withPlan ? 'planned' : 'draft',
      sourceFiles: withSource ? [fileId] : [],
      plan: withPlan ? plan(withSource ? fileId : null) : null,
      planVersion: 0,
      ...(generated ? { generatedFilePath: 'generated/fixture.pptx', generatedPlanVersion: 0, generationStatus: 'generated' } : {}),
    });
    return { deck, project, fileId };
  }

  const pollQuality = async (suffix, cookie = ownerCookie, expect = 'current', timeoutMs = 8_000) => {
    const started = Date.now();
    for (;;) {
      const res = await request('GET', suffix, cookie);
      const quality = res.json?.data?.quality;
      if (quality?.status === expect) return quality;
      if (Date.now() - started > timeoutMs) {
        throw new Error(`quality never reached "${expect}": ${res.status} ${res.text}`);
      }
      await delay(50);
    }
  };

  const { deck: deckA, fileId: fileA } = await makeDeck({ title: 'API deck', generated: true });
  const { deck: deckB } = await makeDeck({ title: 'Concurrent deck', withSource: false });
  const { deck: deckC } = await makeDeck({ title: 'Dedupe deck', withSource: false });
  const { deck: deckNoPlan } = await makeDeck({ title: 'Planless deck', withSource: false, withPlan: false });
  const analysisVersion = qualityAnalysisVersion({
    tableRows: env.generation.maxTableRowsPerSlide,
    tableColumns: env.generation.maxTableColumnsPerSlide,
  });
  const qualityUrl = (deck) => `/presentations/${deck._id}/quality`;

  await t.test('sessions, id validation and ownership are enforced', async () => {
    for (const [method, suffix, body] of [
      ['POST', `${qualityUrl(deckA)}/analyze`, {}],
      ['GET', qualityUrl(deckA)],
      ['GET', `${qualityUrl(deckA)}/status`],
    ]) {
      const res = await request(method, suffix, null, body);
      assert.equal(res.status, 401, `${method} ${suffix} without a session`);
    }
    assert.equal((await request('POST', '/presentations/not-an-id/quality/analyze', ownerCookie, {})).status, 400);
    assert.equal((await request('GET', `/presentations/${id()}/quality`, ownerCookie)).status, 404);
    for (const suffix of [`${qualityUrl(deckA)}/analyze`, qualityUrl(deckA), `${qualityUrl(deckA)}/status`]) {
      const method = suffix.endsWith('analyze') ? 'POST' : 'GET';
      const res = await request(method, suffix, strangerCookie, method === 'POST' ? {} : undefined);
      assert.equal(res.status, 404, `foreign access to ${suffix}`);
      assert.doesNotMatch(res.text, /storagePath|generatedFilePath|monthly\.csv/);
    }
  });

  await t.test('analyze runs in the background and returns a current report to the owner', async () => {
    const before = await Presentation.findById(deckA._id).lean();
    const started = await request('POST', `${qualityUrl(deckA)}/analyze`, ownerCookie, {});
    assert.equal(started.status, 202);
    const queued = started.json.data.quality;
    assert.equal(queued.status, 'queued');
    assert.equal(queued.deduplicated, false);
    assert.equal(queued.job.status, 'queued');
    assert.ok(queued.job.queuedAt);
    assert.equal(queued.report, null);

    const quality = await pollQuality(qualityUrl(deckA));
    assert.equal(quality.status, 'current');
    assert.equal(quality.reportStatus, 'current');
    assert.equal(quality.job.status, 'complete');
    assert.equal(quality.job.error, null);
    assert.equal(quality.reanalysisAvailable, false);
    assert.equal(quality.presentationVersion, 0);
    assert.equal(quality.analysisVersion, analysisVersion);
    const report = quality.report;
    assert.equal(report.status, 'complete');
    assert.equal(report.presentationId, String(deckA._id));
    assert.equal(report.presentationVersion, 0);
    assert.equal(report.sourceRevisions[0].fileId, String(fileA));
    assert.equal(report.sourceRevisions[0].processingRevision, 1);
    assert.ok(Array.isArray(report.findings));
    assert.ok(report.summary.slideCount >= 1);
    assert.equal(report.summary.total, Object.values(report.summary.severityCounts).reduce((a, b) => a + b, 0));

    // Cheap status poll carries the lifecycle but never the report payload.
    const status = await request('GET', `${qualityUrl(deckA)}/status`, ownerCookie);
    assert.equal(status.status, 200);
    const state = status.json.data.quality;
    assert.equal(state.status, 'current');
    assert.equal(state.reportStatus, 'current');
    assert.equal(state.report, null);
    assert.equal(state.job.status, 'complete');

    // Only quality fields may change: plan, version, export state and the
    // edit timestamp stay exactly as the editor left them (§6).
    const after = await Presentation.findById(deckA._id).lean();
    for (const field of ['updatedAt', 'planVersion', 'plan', 'status', 'generatedFilePath', 'generatedPlanVersion',
      'generationStatus', 'generatedTheme', 'slideCount', 'sourceFiles', 'title', 'work']) {
      assert.deepEqual(after[field], before[field], `${field} must not change during analysis`);
    }
    assert.equal(after.qualityStatus, 'complete');
    assert.equal(after.qualityError, null);
    assert.equal(after.qualityWork, undefined);
  });

  await t.test('duplicate and concurrent analyze requests share a single job', async () => {
    // Same identity: a waiting job is shared, never duplicated (§10).
    const queuedAt = '2026-11-28T00:00:00.000Z';
    const identity = { presentationId: String(deckC._id), presentationVersion: 0, sourceRevisions: [], analysisVersion };
    await Presentation.updateOne({ _id: deckC._id }, {
      $set: {
        qualityStatus: 'queued',
        qualityJob: { identity, queuedAt },
        qualityWork: { availableAt: new Date(Date.now() + 60_000), attempts: 0 },
      },
    });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = await request('POST', `${qualityUrl(deckC)}/analyze`, ownerCookie, {});
      assert.equal(res.status, 202);
      const quality = res.json.data.quality;
      assert.equal(quality.status, 'queued');
      assert.equal(quality.deduplicated, true);
      assert.equal(quality.job.queuedAt, queuedAt);
    }
    const held = await Presentation.findById(deckC._id).lean();
    assert.equal(held.qualityWork.attempts, 0, 'a deduplicated request must not create a second job');
    assert.deepEqual(held.qualityJob.identity, identity);

    // Concurrent requests on a fresh deck: exactly one enqueue wins (§13).
    const results = await Promise.all([
      request('POST', `${qualityUrl(deckB)}/analyze`, ownerCookie, {}),
      request('POST', `${qualityUrl(deckB)}/analyze`, ownerCookie, {}),
    ]);
    for (const res of results) assert.ok([200, 202].includes(res.status), res.text);
    assert.equal(results.filter((res) => res.json.data.quality.deduplicated === false).length, 1,
      'exactly one request may create the job');
    await pollQuality(qualityUrl(deckB));
  });

  await t.test('a newer plan version retargets the waiting job instead of reusing the old identity', async () => {
    await Presentation.updateOne({ _id: deckC._id }, { $inc: { planVersion: 1 } });
    const res = await request('POST', `${qualityUrl(deckC)}/analyze`, ownerCookie, {});
    assert.equal(res.status, 202);
    const quality = res.json.data.quality;
    assert.equal(quality.deduplicated, true);
    assert.equal(quality.presentationVersion, 1, 'the response reports the new identity');
    const held = await Presentation.findById(deckC._id).lean();
    assert.equal(held.qualityJob.identity.presentationVersion, 1, 'the queued job now targets version 1');
    assert.equal(held.qualityJob.queuedAt, '2026-11-28T00:00:00.000Z', 'the job is retargeted, not duplicated');
    assert.equal(held.qualityWork.attempts, 0);

    // Release the held claim: the retargeted job analyzes the new identity.
    await Presentation.updateOne({ _id: deckC._id }, { $set: { 'qualityWork.availableAt': new Date(Date.now() - 1_000) } });
    startQualityAnalysis();
    const current = await pollQuality(qualityUrl(deckC));
    assert.equal(current.presentationVersion, 1);
    assert.equal(current.report.presentationVersion, 1);
  });

  await t.test('source reprocessing marks the report stale and reanalysis restores current', async () => {
    await DocumentContent.updateOne({ file: fileA }, { $set: { processingRevision: 2 } });
    const stale = (await request('GET', qualityUrl(deckA), ownerCookie)).json.data.quality;
    assert.equal(stale.status, 'stale');
    assert.equal(stale.reportStatus, 'stale');
    assert.equal(stale.report, null, 'a stale report is never returned as actionable content');
    assert.ok(stale.staleSince, 'the client can see when the stored report stopped being current');
    assert.equal(stale.reanalysisAvailable, true);
    assert.equal(stale.job.status, 'complete');

    const requeued = await request('POST', `${qualityUrl(deckA)}/analyze`, ownerCookie, {});
    assert.equal(requeued.status, 202);
    assert.equal(requeued.json.data.quality.deduplicated, false, 'a stale identity is a new analysis');
    const fresh = await pollQuality(qualityUrl(deckA));
    assert.equal(fresh.status, 'current');
    assert.equal(fresh.report.sourceRevisions[0].processingRevision, 2);
  });

  await t.test('quality responses never leak storage paths, source content or credentials', async () => {
    const bodies = [];
    for (const suffix of [`${qualityUrl(deckA)}/analyze`, qualityUrl(deckA), `${qualityUrl(deckA)}/status`]) {
      const method = suffix.endsWith('analyze') ? 'POST' : 'GET';
      const res = await request(method, suffix, ownerCookie, method === 'POST' ? {} : undefined);
      bodies.push(res.text);
    }
    for (const body of bodies) {
      assert.doesNotMatch(body, /storagePath|generatedFilePath|passwordHash|textBlocks|monthly\.csv/);
      assert.doesNotMatch(body, new RegExp(SECRET));
      assert.doesNotMatch(body, /"__v"/);
    }
  });

  await t.test('a presentation without a saved plan cannot be analyzed', async () => {
    const res = await request('POST', `${qualityUrl(deckNoPlan)}/analyze`, ownerCookie, {});
    assert.equal(res.status, 422);
    assert.match(res.text, /no saved plan/i);
    const state = (await request('GET', qualityUrl(deckNoPlan), ownerCookie)).json.data.quality;
    assert.equal(state.status, 'not_analyzed');
    assert.equal(state.reanalysisAvailable, false, 'reanalysis is not offered without a plan');
    assert.equal(state.job.status, 'none');
  });
});
