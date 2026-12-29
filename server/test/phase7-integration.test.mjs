import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';

test('Stage I cross-feature freshness, authorization and recovery', { skip: !mongoBinary, timeout: 90_000 }, async (t) => {
  const { request, createDeck, Presentation, DocumentContent, UploadedFile, project, stranger } = await startStageH(t);
  const { default: storage } = await import('../src/services/storageService.js');
  const { recoverStalePlanning } = await import('../src/services/presentationService.js');
  const get = (route) => request('GET', route);
  const post = (route, body) => request('POST', route, body);
  const quality = async (route) => (await get(`${route}/quality`)).data.quality;
  const status = async (route) => (await get(`${route}/status`)).data.status;
  const completed = (route) => until(() => status(route), ({ state }) => state === 'generated');

  await t.test('pending quality becomes stale on an editor save; processing sources hide the last report before replacing extraction', async () => {
    const { route, file, deck, document } = await createDeck();
    await post(`${route}/quality/analyze`, {});
    const current = await until(() => quality(route), ({ status }) => status === 'current');
    assert.equal(current.presentationVersion, 0);
    const old = await Presentation.findById(deck._id).lean();
    await Presentation.updateOne({ _id: deck._id }, { $set: { qualityStatus: 'processing', qualityJob: old.qualityJob,
      qualityWork: { token: 'held', attempts: 1, availableAt: new Date(Date.now() + 60_000) } } });
    assert.equal((await request('PATCH', route, { planVersion: 0, theme: 'dark' })).status, 200);
    const obsolete = await quality(route);
    assert.equal(obsolete.job.status, 'stale');
    assert.equal(obsolete.report, null);
    assert.equal(obsolete.reanalysisAvailable, true);
    assert.equal((await post(`${route}/quality/analyze`, {})).status, 202);
    const analyzed = await until(() => quality(route), ({ status }) => status === 'current');
    assert.equal(analyzed.presentationVersion, 1);

    await UploadedFile.updateOne({ _id: file._id }, { $set: { processingStatus: 'processing' } });
    const busy = await quality(route);
    assert.equal(busy.reportStatus, 'stale');
    assert.equal(busy.sourcesBusy, true);
    assert.equal(busy.report, null);
    assert.equal(busy.reanalysisAvailable, false);
    assert.equal((await post(`${route}/quality/analyze`, {})).status, 409);
    await DocumentContent.updateOne({ _id: document._id }, { $inc: { processingRevision: 1 } });
    await UploadedFile.updateOne({ _id: file._id }, { $set: { processingStatus: 'processed' } });
    assert.equal((await quality(route)).status, 'stale');
    await post(`${route}/quality/analyze`, {});
    const refreshed = await until(() => quality(route), ({ status }) => status === 'current');
    assert.equal(refreshed.report.sourceRevisions[0].processingRevision, 2);
    assert.equal(refreshed.presentationVersion, 1);
  });

  await t.test('all public review/history/export routes require ownership and reject oversized bodies', async () => {
    const { route } = await createDeck();
    const { data: { version } } = await post(`${route}/versions`, { name: 'Private', planVersion: 0 });
    const proposal = randomUUID();
    const findingId = `ai-${'a'.repeat(20)}`;
    const at = new Date().toISOString();
    const selection = { reportUpdatedAt: at, planVersion: 0, findingIds: ['element-overlap:2:1'] };
    const paths = [
      ['GET', ''], ['GET', '/quality'], ['GET', '/quality/status'], ['POST', '/quality/analyze', {}],
      ['POST', '/quality/fixes/preview', selection],
      ['POST', '/quality/fixes/apply', { ...selection, confirmed: true, confirmationToken: 'a'.repeat(64) }],
      ['GET', '/quality/critique'], ['GET', '/quality/critique/status'], ['POST', '/quality/critique', { planVersion: 0 }],
      ['GET', '/quality/refinements'], ['POST', '/quality/refinements', { planVersion: 0, critiqueAnalyzedAt: at, findingId }],
      ['GET', `/quality/refinements/${proposal}`], ['GET', `/quality/refinements/${proposal}/status`],
      ['POST', `/quality/refinements/${proposal}/apply`, { planVersion: 0, confirmed: true }],
      ['POST', `/quality/refinements/${proposal}/reject`, { planVersion: 0 }],
      ['GET', '/versions'], ['POST', '/versions', { name: 'Extra version', planVersion: 0 }],
      ['GET', `/versions/${version.id}`], ['GET', `/versions/${version.id}/slides/4/asset`],
      ['POST', `/versions/${version.id}/restore`, { planVersion: 0, confirmed: true }],
      ['GET', '/export-review'], ['GET', '/status'], ['GET', '/download'], ['POST', '/generate', { planVersion: 0 }],
      ['DELETE', '/generated-file'],
    ];
    for (const [method, endpoint, body] of paths) {
      assert.equal((await request(method, `${route}${endpoint}`, body, null)).status, 401, endpoint);
      assert.equal((await request(method, `${route}${endpoint}`, body, stranger)).status, 404, endpoint);
    }
    assert.equal((await post(`${route}/versions`, { planVersion: 0, name: 'A'.repeat(1_100_000) })).status, 413);
    assert.equal((await get(`${route}/versions`)).data.versions.length, 1);
  });

  await t.test('missing artifact is retryable and simultaneous exports claim one replacement', async () => {
    const { route, deck } = await createDeck();
    assert.equal((await post(`${route}/generate`, { planVersion: 0 })).status, 202);
    const first = await completed(route);
    const before = await Presentation.findById(deck._id).lean();
    await storage.remove(before.generatedFilePath, { strict: true });
    assert.equal((await get(`${route}/download`)).status, 404);
    const failed = await status(route);
    assert.equal(failed.state, 'failed');
    assert.equal(failed.hasFile, false);
    assert.match(failed.error, /Generate it again/);
    const starts = await Promise.all(Array.from({ length: 2 }, () => post(`${route}/generate`, { planVersion: 0 })));
    assert.deepEqual(starts.map(({ status }) => status).sort(), [202, 409]);
    const restored = await completed(route);
    assert.notEqual(restored.artifact.artifactId, first.artifact.artifactId);
    assert.equal(restored.planVersion, 0);
    assert.equal((await get(`${route}/download`)).status, 200);
  });

  await t.test('source deletion keeps historical text, stales reviews and downloads, and prevents restore', async () => {
    const { route, file, plan } = await createDeck();
    const original = structuredClone(plan);
    delete original.slides[3].chartData;
    assert.equal((await request('PATCH', route, { planVersion: 0, presentationPlan: original })).status, 200);
    const { data: { version } } = await post(`${route}/versions`, { name: 'Original extraction', planVersion: 1 });
    const historical = `${route}/versions/${version.id}`;
    assert.equal((await get(`${historical}/slides/4/asset`)).status, 200);
    await post(`${route}/quality/analyze`, {});
    await until(() => quality(route), ({ status }) => status === 'current');
    await post(`${route}/generate`, { planVersion: 1 });
    await completed(route);
    assert.equal((await request('DELETE', `/files/${file._id}`)).status, 200);
    assert.equal((await quality(route)).status, 'stale');
    assert.equal((await status(route)).state, 'stale');
    assert.equal((await get(`${route}/download`)).status, 409);
    const historicalView = (await get(historical)).data;
    assert.equal(historicalView.planVersion, 1);
    assert.equal(historicalView.version.plan.slides[3].sourceReferences[0].fileId, String(file._id));
    assert.equal(historicalView.canRestore, false);
    assert.match(historicalView.sourceWarning, /not all available/);
    assert.equal((await get(`${historical}/slides/4/asset`)).status, 409);
    assert.equal((await post(`${historical}/restore`, { planVersion: 1, confirmed: true })).status, 409);
  });

  await t.test('history rejects a large editor-valid deck; restore loses to a competing write and respects busy status', async (sub) => {
    const { route, deck, plan } = await createDeck();
    const { data: { version } } = await post(`${route}/versions`, { name: 'Restore target', planVersion: 0 });
    const restore = `${route}/versions/${version.id}/restore`;
    const apply = (version) => post(restore, { planVersion: version, confirmed: true });

    assert.equal((await request('PATCH', route, { planVersion: 0, theme: 'dark' })).status, 200);
    const writer = storage.writeGenerated;
    const written = Promise.withResolvers();
    const publish = Promise.withResolvers();
    storage.writeGenerated = async (...args) => {
      const key = await writer(...args);
      written.resolve();
      await publish.promise;
      return key;
    };
    try {
      assert.equal((await post(`${route}/generate`, { planVersion: 1 })).status, 202);
      await Promise.race([written.promise, delay(8000, undefined, { ref: false }).then(() => assert.fail('Render did not start'))]);
      assert.equal((await apply(1)).status, 409);
    } finally {
      storage.writeGenerated = writer;
      publish.resolve();
    }
    await completed(route);

    const pending = Promise.withResolvers();
    const resume = Promise.withResolvers();
    const update = Presentation.findOneAndUpdate.bind(Presentation);
    sub.mock.method(Presentation, 'findOneAndUpdate', (filter, changes, options) => {
      if (changes.$set?.qualityStatus !== 'queued' || changes.$inc?.planVersion !== 1) return update(filter, changes, options);
      return {
        select(projection) {
          return {
            async lean() {
              pending.resolve();
              await resume.promise;
              return update(filter, changes, options).select(projection).lean();
            },
          };
        },
      };
    });
    const restoration = apply(1);
    try {
      await Promise.race([pending.promise, delay(6000, undefined, { ref: false }).then(() => assert.fail('Restore did not reach its CAS'))]);
      assert.equal((await request('PATCH', route, { planVersion: 1, theme: 'minimal' })).status, 200);
    } finally { resume.resolve(); }
    assert.equal((await restoration).status, 409);
    assert.equal((await get(`${route}/versions`)).data.versions.length, 1, 'a lost restore CAS never inserts a checkpoint');

    const long = { ...plan, estimatedSlideCount: 60, slides: Array.from({ length: 60 }, (_, index) => ({
      ...plan.slides[1], slideNumber: index + 1, bodyContent: 'x'.repeat(4000), speakerNotes: 'y'.repeat(4000),
      keyPoints: Array(3).fill('z'.repeat(500)),
    })) };
    assert.equal((await request('PATCH', route, { planVersion: 2, presentationPlan: long })).status, 200);
    const oversized = await post(`${route}/versions`, { planVersion: 3, name: 'Exceeds checkpoint bytes' });
    assert.equal(oversized.status, 422);
    assert.equal((await apply(3)).status, 422, 'restore refuses if it cannot preserve its predecessor');
    assert.equal((await Presentation.findById(deck._id).lean()).planVersion, 3);
    assert.equal((await get(`${route}/versions`)).data.versions.length, 1);
  });

  await t.test('hold publication across source revision, presentation deletion, and project deletion', async () => {
    for (const operation of ['source', 'presentation', 'project']) {
      const { route, deck, document } = await createDeck();
      const write = storage.writeGenerated;
      const written = Promise.withResolvers();
      const publish = Promise.withResolvers();
      storage.writeGenerated = async (...args) => {
        const key = await write(...args);
        written.resolve(key);
        await publish.promise;
        return key;
      };
      let key;
      try {
        assert.equal((await post(`${route}/generate`, { planVersion: 0 })).status, 202);
        key = await Promise.race([written.promise, delay(8000, undefined, { ref: false }).then(() => assert.fail('Render did not reach storage'))]);
        if (operation === 'source') {
          await DocumentContent.updateOne({ _id: document._id }, { $inc: { processingRevision: 1 } });
          await Presentation.updateOne({ _id: deck._id }, { $inc: { qualitySourceEpoch: 1 } }, { timestamps: false });
        } else {
          const target = operation === 'presentation' ? route : `/projects/${project._id}`;
          assert.equal((await request('DELETE', target)).status, 200);
          assert.equal((await get(`${route}/download`)).status, 404);
        }
      } finally {
        storage.writeGenerated = write;
        publish.resolve();
      }
      await until(async () => {
        try { await storage.read(key, 1024 * 1024); return false; } catch (error) { return error.code === 'ENOENT'; }
      }, Boolean);
      const row = await until(() => Presentation.findById(deck._id).select('+exportArtifact').lean(), (value) =>
        operation === 'presentation' ? value === null : value?.status === 'failed');
      assert.equal(row?.exportArtifact, undefined);
      if (operation === 'source') assert.equal((await status(route)).hasFile, false);
    }
  });

  await t.test('startup marks only lease-less AI reviews and exports retryable', async () => {
    // The fixture project was removed above; startup must still settle the work
    // without making the orphan visible or rewriting its saved plan.
    const { deck } = await createDeck();
    const waiting = new Date(Date.now() + 90_000);
    const job = { id: randomUUID(), queuedAt: new Date(), key: 'test' };
    await Presentation.updateOne({ _id: deck._id }, { $set: { status: 'generating',
      critiqueJob: job, critiqueStatus: 'processing', refinementJob: { ...job, expiresAt: waiting }, refinementStatus: 'queued',
      qualityStatus: 'processing', qualityWork: { token: 'legitimate', availableAt: waiting, attempts: 1 } } });
    assert.ok(await recoverStalePlanning() >= 3);
    const row = await Presentation.findById(deck._id).select('+exportJob +critiqueStatus +critiqueError +refinementStatus +refinementError').lean();
    assert.equal(row.critiqueStatus, 'failed');
    assert.equal(row.refinementStatus, 'failed');
    assert.equal(row.generationStatus, 'failed');
    assert.equal(row.qualityWork.token, 'legitimate');
    assert.equal(row.planVersion, 0);
    assert.ok(row.plan);
  });
});
