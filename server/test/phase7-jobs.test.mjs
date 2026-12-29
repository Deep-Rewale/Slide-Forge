import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

test('Phase 7 Stage C: quality jobs share the durable-work infrastructure', { skip: !binary, timeout: 90_000 }, async (t) => {
  const instance = await MongoMemoryServer.create({ binary: { systemBinary: binary } });

  process.env.NODE_ENV = 'test';
  process.env.STORAGE_PROVIDER = 'local';
  process.env.AI_PROVIDER = 'mock';
  process.env.LOG_LEVEL = 'error';
  process.env.MONGODB_URI = instance.getUri('slideforge_quality_jobs');

  const { default: Project } = await import('../src/models/Project.js');
  const { default: Presentation } = await import('../src/models/Presentation.js');
  const { default: DocumentContent } = await import('../src/models/DocumentContent.js');
  const { default: env } = await import('../src/config/env.js');
  const { recoverStalePlanning } = await import('../src/services/presentationService.js');
  const {
    requestQualityAnalysis, getQualityState, runQualityAnalysis, startQualityAnalysis,
  } = await import('../src/services/presentation/quality/qualityService.js');
  const { qualityAnalysisVersion } = await import('../src/services/presentation/quality/qualityEngine.js');
  const { sourceRevisionsFor } = await import('../src/services/presentation/quality/qualityFreshness.js');

  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  t.after(async () => {
    await mongoose.disconnect();
    await instance.stop();
  });

  const id = () => new mongoose.Types.ObjectId();
  const ownerId = id();
  const analysisVersion = qualityAnalysisVersion({
    tableRows: env.generation.maxTableRowsPerSlide,
    tableColumns: env.generation.maxTableColumnsPerSlide,
  });
  const past = new Date(Date.now() - 60_000);
  const future = new Date(Date.now() + 60_000);

  const plan = (fileId) => ({
    title: 'Quality job deck',
    slides: [
      { slideNumber: 1, type: 'title', title: 'Quarterly review', subtitle: 'Stage C', keyPoints: [], speakerNotes: '', sourceReferences: [] },
      { slideNumber: 2, type: 'text', title: 'Delivery', subtitle: '', bodyContent: 'Milestones landed on time.', keyPoints: ['Two releases shipped'], speakerNotes: '', sourceReferences: [] },
      { slideNumber: 3, type: 'table', title: 'Monthly counts', subtitle: '', bodyContent: '', keyPoints: [], speakerNotes: '', sourceReferences: fileId ? [{ fileId, format: 'csv' }] : [] },
    ],
  });

  async function makeDeck(title, { withSource = true } = {}) {
    const project = await Project.create({ user: ownerId, name: `${title} project` });
    const fileId = withSource ? id() : null;
    if (withSource) {
      await DocumentContent.create({
        project: project._id, file: fileId, fileName: 'monthly.csv', fileType: 'csv', processingRevision: 1,
        tables: [{ header: ['Month', 'Count'], rows: [['Jan', '2'], ['Feb', '3']] }],
      });
    }
    const deck = await Presentation.create({
      project: project._id, owner: ownerId, title, status: 'planned',
      sourceFiles: withSource ? [fileId] : [],
      plan: plan(withSource ? fileId : null),
      planVersion: 0,
    });
    return { deck, fileId };
  }

  const stateOf = (deck) => getQualityState(ownerId, String(deck._id));
  const pollState = async (deck, accept, what, timeoutMs = 8_000) => {
    const started = Date.now();
    for (;;) {
      const state = await stateOf(deck);
      if (accept(state)) return state;
      if (Date.now() - started > timeoutMs) throw new Error(`never reached ${what}: ${JSON.stringify(state)}`);
      await delay(50);
    }
  };
  const pollCurrent = (deck) => pollState(deck, (s) => s.status === 'current', 'current');
  const stored = (deck) => Presentation.findById(deck._id).select('+qualityReport').lean();
  const claim = (deck, work, qualityJob) => Presentation.updateOne(
    { _id: deck._id }, { $set: { qualityStatus: work.status, qualityWork: work.work, qualityJob } },
  );

  await t.test('a queued job completes and touches nothing but quality fields', async () => {
    const { deck, fileId } = await makeDeck('Lifecycle');
    const before = await stored(deck);
    const queued = await requestQualityAnalysis(ownerId, String(deck._id));
    assert.equal(queued.status, 'queued');
    assert.equal(queued.deduplicated, false);
    assert.equal(queued.job.retryable, false);

    const current = await pollCurrent(deck);
    assert.equal(current.job.status, 'complete');
    assert.equal(current.job.error, null);
    assert.equal(current.reanalysisAvailable, false);
    assert.equal(current.report.status, 'complete');
    assert.equal(current.report.presentationId, String(deck._id));
    assert.equal(current.report.presentationVersion, 0);
    assert.equal(current.report.analysisVersion, analysisVersion);
    assert.equal(current.report.sourceRevisions[0].fileId, String(fileId));
    assert.equal(current.report.sourceRevisions[0].processingRevision, 1);

    const after = await stored(deck);
    for (const field of ['updatedAt', 'planVersion', 'plan', 'status', 'generatedFilePath', 'generatedPlanVersion',
      'generationStatus', 'generationError', 'generatedTheme', 'slideCount', 'sourceFiles', 'title', 'work', 'processingError']) {
      assert.deepEqual(after[field], before[field], `${field} must not change during analysis`);
    }
    assert.equal(after.qualityStatus, 'complete');
    assert.equal(after.qualityError, null);
    assert.equal(after.qualityWork, undefined);
  });

  await t.test('queued and processing states are observable without recomputing', async () => {
    const { deck } = await makeDeck('Observable', { withSource: false });
    const identity = { presentationId: String(deck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion };
    await claim(deck, { status: 'queued', work: { availableAt: future, attempts: 0 } }, { identity, queuedAt: '2026-11-28T00:00:00.000Z' });
    const queued = await stateOf(deck);
    assert.equal(queued.status, 'queued');
    assert.equal(queued.report, null);
    assert.equal(queued.reanalysisAvailable, false);
    assert.equal(queued.job.queuedAt, '2026-11-28T00:00:00.000Z');

    await claim(deck, { status: 'processing', work: { availableAt: future, attempts: 1, token: 'in-flight' } }, { identity, queuedAt: '2026-11-28T00:00:00.000Z' });
    const processing = await stateOf(deck);
    assert.equal(processing.status, 'processing');
    assert.equal(processing.reportStatus, 'none');
    // GET never recomputes: the claim is untouched.
    assert.equal((await stored(deck)).qualityWork.attempts, 1);

    await Presentation.updateOne(
      { _id: deck._id },
      { $set: { qualityStatus: 'none', qualityJob: null }, $unset: { qualityWork: 1 } },
    );
    assert.equal((await stateOf(deck)).status, 'not_analyzed');
  });

  await t.test('a changed source revision retargets the queued job to the new identity', async () => {
    const { deck, fileId } = await makeDeck('Source retarget');
    const document = await DocumentContent.findOne({ file: fileId }).lean();
    const identityA = {
      presentationId: String(deck._id), presentationVersion: 0,
      sourceRevisions: sourceRevisionsFor([fileId], [document]), analysisVersion,
    };
    const queuedAt = '2026-11-28T00:00:00.000Z';
    await claim(deck, { status: 'queued', work: { availableAt: future, attempts: 0 } }, { identity: identityA, queuedAt });

    await DocumentContent.updateOne({ file: fileId }, { $set: { processingRevision: 2 } });
    const res = await requestQualityAnalysis(ownerId, String(deck._id));
    assert.equal(res.status, 'queued', 'the waiting job is reused, not duplicated');
    assert.equal(res.deduplicated, true);
    const held = await stored(deck);
    assert.equal(held.qualityJob.identity.sourceRevisions[0].processingRevision, 2, 'the job now targets revision 2');
    assert.equal(held.qualityJob.queuedAt, queuedAt, 'one job slot — retargeted, never duplicated');
    assert.equal(held.qualityWork.attempts, 0);

    await Presentation.updateOne({ _id: deck._id }, { $set: { 'qualityWork.availableAt': past } });
    startQualityAnalysis();
    const current = await pollCurrent(deck);
    assert.equal(current.report.sourceRevisions[0].processingRevision, 2, 'the report matches the new identity');
    assert.equal(current.presentationVersion, 0);
  });

  await t.test('a report captured for an older identity is never saved as current', async () => {
    const { deck } = await makeDeck('Plan race', { withSource: false });
    const identityA = { presentationId: String(deck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion };
    await claim(deck, { status: 'queued', work: { availableAt: past, attempts: 1, token: 'tok-a' } }, { identity: identityA, queuedAt: '2026-11-28T00:00:00.000Z' });
    const rowA = await stored(deck);
    const filterA = {
      _id: deck._id, qualityStatus: { $in: ['queued', 'processing'] },
      'qualityWork.token': 'tok-a', 'qualityJob.identity': identityA,
    };

    // Identity B appears while the analysis for A is in flight.
    await Presentation.updateOne({ _id: deck._id }, { $inc: { planVersion: 1 } });
    await runQualityAnalysis(rowA, filterA);

    const after = await stored(deck);
    assert.ok(!after.qualityReport, 'the superseded report must not be stored');
    assert.equal(after.qualityStatus, 'failed');
    assert.match(after.qualityError, /changed during analysis/i);
    assert.equal(after.qualityWork, undefined);
    const state = await stateOf(deck);
    assert.equal(state.status, 'failed');
    assert.equal(state.reportStatus, 'none');
    assert.equal(state.job.retryable, true);
    assert.equal(state.reanalysisAvailable, true);

    // The newer identity can be analyzed right away.
    const retry = await requestQualityAnalysis(ownerId, String(deck._id));
    assert.equal(retry.deduplicated, false);
    const current = await pollCurrent(deck);
    assert.equal(current.report.presentationVersion, 1);
  });

  await t.test('source reprocessing during analysis marks the result superseded', async (t) => {
    const { deck, fileId } = await makeDeck('Source race');
    const document = await DocumentContent.findOne({ file: fileId }).lean();
    const identityA = {
      presentationId: String(deck._id), presentationVersion: 0,
      sourceRevisions: sourceRevisionsFor([fileId], [document]), analysisVersion,
    };
    await claim(deck, { status: 'queued', work: { availableAt: past, attempts: 1, token: 'tok-b' } }, { identity: identityA, queuedAt: '2026-11-28T00:00:00.000Z' });
    const row = await stored(deck);
    const filter = {
      _id: deck._id, qualityStatus: { $in: ['queued', 'processing'] },
      'qualityWork.token': 'tok-b', 'qualityJob.identity': identityA,
    };

    // The source is reprocessed between the capture and the freshness re-check:
    // the first revision read is the stale one the analysis started from.
    const realFind = DocumentContent.find.bind(DocumentContent);
    let reads = 0;
    t.mock.method(DocumentContent, 'find', (...args) => {
      reads += 1;
      if (reads === 1) {
        return {
          select() { return this; },
          async lean() {
            await DocumentContent.updateOne({ file: fileId }, { $inc: { processingRevision: 1 } });
            return [document];
          },
        };
      }
      return realFind(...args);
    });

    await runQualityAnalysis(row, filter);
    const after = await stored(deck);
    assert.equal(reads, 2, 'capture and re-check each read the revision projection once');
    assert.ok(!after.qualityReport, 'a report for the pre-reprocessing revision is never stored');
    assert.equal(after.qualityStatus, 'failed');
    assert.match(after.qualityError, /source content changed/i);
    assert.equal(after.qualityWork, undefined);
  });

  for (const { change, retry } of [
    { change: 'plan version', retry: false },
    { change: 'source revision', retry: false },
    { change: 'source revision', retry: true },
  ]) {
    await t.test(`in-flight retarget on ${change} fences the old ${retry ? 'retry' : 'completion and failure'}`, {
      timeout: 10_000,
    }, async (t) => {
      const sourceOnly = change === 'source revision';
      const { deck, fileId } = await makeDeck(`In-flight ${change}`, { withSource: sourceOnly });
      const aAtCommit = Promise.withResolvers();
      const bAtCommit = Promise.withResolvers();
      const finishA = Promise.withResolvers();
      const finishB = Promise.withResolvers();
      const oldWrites = [];
      const updateOne = Presentation.updateOne.bind(Presentation);
      let tokenA;

      t.mock.method(Presentation, 'updateOne', (filter, update, options) => {
        if (String(filter._id) !== String(deck._id)) return updateOne(filter, update, options);

        return (async () => {
          const token = filter['qualityWork.token'];
          if (update.$set?.qualityReport) {
            if (!tokenA) {
              tokenA = token;
              aAtCommit.resolve(filter);
              await finishA.promise;
              if (retry) throw new Error('fixture: interrupted persistence');
            } else {
              bAtCommit.resolve(filter);
              await finishB.promise;
            }
          }
          const result = await updateOne(filter, update, options);
          if (token === tokenA) oldWrites.push({ filter, update, matched: result.matchedCount });
          return result;
        })();
      });

      try {
        await requestQualityAnalysis(ownerId, String(deck._id));
        const filterA = await aAtCommit.promise;
        const a = await stored(deck);
        assert.equal(a.qualityStatus, 'processing');
        assert.ok(tokenA);
        assert.equal(a.qualityWork.token, tokenA);
        assert.deepEqual(filterA['qualityJob.identity'], a.qualityJob.identity);

        // Pause A after its final source check, so even the source-only
        // case must reject the actual Mongo write rather than an early check.
        if (sourceOnly) {
          await DocumentContent.updateOne({ file: fileId }, { $inc: { processingRevision: 1 } });
        } else {
          await Presentation.updateOne({ _id: deck._id }, { $inc: { planVersion: 1 } });
        }
        const retargeted = await requestQualityAnalysis(ownerId, String(deck._id));
        assert.equal(retargeted.status, 'queued');
        const queuedB = await stored(deck);
        assert.notDeepEqual(queuedB.qualityJob.identity, a.qualityJob.identity);
        assert.equal(queuedB.qualityWork.token, undefined);
        assert.equal(queuedB.qualityWork.attempts, 0);
        assert.ok(queuedB.qualityWork.availableAt <= new Date());

        finishA.resolve();
        const filterB = await bAtCommit.promise;
        const processingB = await stored(deck);
        assert.equal(processingB.qualityStatus, 'processing');
        assert.equal(processingB.qualityError, null);
        assert.equal(processingB.qualityReport, undefined);
        assert.deepEqual(processingB.qualityJob, queuedB.qualityJob);
        assert.deepEqual(filterB['qualityJob.identity'], queuedB.qualityJob.identity);
        assert.equal(processingB.qualityWork.token, filterB['qualityWork.token']);
        assert.notEqual(processingB.qualityWork.token, tokenA);
        assert.equal(processingB.qualityWork.attempts, 1);
        assert.ok(processingB.qualityWork.availableAt > new Date());
        assert.equal(oldWrites.length, retry ? 1 : 2);
        for (const write of oldWrites) {
          assert.equal(write.matched, 0);
          assert.deepEqual(write.filter['qualityJob.identity'], a.qualityJob.identity);
        }
        if (retry) assert.ok(oldWrites[0].update.$set['qualityWork.availableAt']);
        else assert.equal(oldWrites[1].update.$set.qualityStatus, 'failed');

        // Another server could already have claimed B when A's writes arrive.
        // Replay the exact writes against both a live B lease and its report.
        for (const write of oldWrites) {
          assert.equal((await updateOne(write.filter, write.update, { timestamps: false })).matchedCount, 0);
        }
        assert.deepEqual(await stored(deck), processingB);

        finishB.resolve();
        const current = await pollCurrent(deck);
        assert.equal(current.report.presentationVersion, sourceOnly ? 0 : 1);
        assert.deepEqual(current.report.sourceRevisions, queuedB.qualityJob.identity.sourceRevisions);
        if (sourceOnly) assert.equal(current.report.sourceRevisions[0].processingRevision, 2);
        const complete = await stored(deck);
        assert.equal(complete.qualityStatus, 'complete');
        assert.equal(complete.qualityWork, undefined);
        assert.deepEqual(complete.qualityReport, current.report);
        for (const write of oldWrites) {
          assert.equal((await updateOne(write.filter, write.update, { timestamps: false })).matchedCount, 0);
        }
        assert.deepEqual(await stored(deck), complete);
      } finally {
        finishA.resolve();
        finishB.resolve();
      }
    });
  }

  await t.test('a failed analysis records a safe error and a later request succeeds', async () => {
    const { deck } = await makeDeck('Retry', { withSource: false });
    const originalPlan = deck.plan;
    // Queued, then the plan is wiped before the claim runs (re-plan in flight).
    await claim(deck, { status: 'queued', work: { availableAt: past, attempts: 1, token: 'tok-c' } },
      { identity: { presentationId: String(deck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion }, queuedAt: '2026-11-28T00:00:00.000Z' });
    await Presentation.updateOne({ _id: deck._id }, { $set: { plan: null } });
    startQualityAnalysis();

    const failed = await pollState(deck, (s) => s.status === 'failed', 'failed');
    assert.match(failed.job.error, /no saved plan/i);
    assert.equal(failed.job.retryable, true);
    assert.equal(failed.reportStatus, 'none');
    assert.doesNotMatch(failed.job.error, /at \/|Error:|mongod/);

    await Presentation.updateOne({ _id: deck._id }, { $set: { plan: originalPlan } });
    const retry = await requestQualityAnalysis(ownerId, String(deck._id));
    assert.equal(retry.deduplicated, false, 'a failed job does not block a fresh analysis');
    assert.equal((await pollCurrent(deck)).status, 'current');
  });

  await t.test('exhausted attempts fail the job without rerunning it', async () => {
    const { deck } = await makeDeck('Exhausted', { withSource: false });
    await claim(deck, { status: 'queued', work: { availableAt: past, attempts: 2, token: 'previous' } },
      { identity: { presentationId: String(deck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion }, queuedAt: '2026-11-28T00:00:00.000Z' });
    const before = await stored(deck);
    startQualityAnalysis();

    const failed = await pollState(deck, (s) => s.status === 'failed', 'exhausted failure');
    assert.match(failed.job.error, /interrupted/i);
    const after = await stored(deck);
    assert.ok(!after.qualityReport, 'an exhausted job must not run a third attempt');
    assert.equal(after.qualityStatus, 'failed');
    assert.equal(after.qualityWork, undefined);
    assert.deepEqual(after.updatedAt, before.updatedAt);
    assert.equal(failed.job.retryable, true, 'the owner can request analysis again');
  });

  await t.test('an exhaustion sweep started for A leaves the replacement B queued', { timeout: 10_000 }, async (t) => {
    const { deck } = await makeDeck('Exhaustion race', { withSource: false });
    const sweepStarted = Promise.withResolvers();
    const finishSweep = Promise.withResolvers();
    const sweepResult = Promise.withResolvers();
    const updateMany = Presentation.updateMany.bind(Presentation);
    let paused = false;
    t.mock.method(Presentation, 'updateMany', (filter, update, options) => {
      if (paused || !filter['qualityWork.attempts']) return updateMany(filter, update, options);
      paused = true;
      return (async () => {
        sweepStarted.resolve();
        await finishSweep.promise;
        const result = await updateMany(filter, update, options);
        sweepResult.resolve(result);
        return result;
      })();
    });

    try {
      await claim(deck, { status: 'processing', work: { availableAt: past, attempts: 2, token: 'expired-a' } },
        { identity: { presentationId: String(deck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion }, queuedAt: '2026-11-28T00:00:00.000Z' });
      startQualityAnalysis();
      await sweepStarted.promise;
      await Presentation.updateOne({ _id: deck._id }, { $inc: { planVersion: 1 } });
      assert.equal((await requestQualityAnalysis(ownerId, String(deck._id))).status, 'queued');
      assert.equal((await stored(deck)).qualityWork.attempts, 0);
      finishSweep.resolve();
      assert.equal((await sweepResult.promise).matchedCount, 0);
      assert.equal((await pollCurrent(deck)).report.presentationVersion, 1);
    } finally {
      finishSweep.resolve();
    }
  });

  await t.test('restart recovery resumes queued and processing jobs and fails lease-less rows', async () => {
    // Queued when the process died: due on the next poll of a fresh process.
    const queuedDeck = (await makeDeck('Restart queued', { withSource: false })).deck;
    await claim(queuedDeck, { status: 'queued', work: { availableAt: past, attempts: 0, token: 'crashed-q' } },
      { identity: { presentationId: String(queuedDeck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion }, queuedAt: '2026-11-28T00:00:00.000Z' });
    startQualityAnalysis();
    assert.equal((await pollCurrent(queuedDeck)).status, 'current');

    // Processing when the process died: recovered once the lease expires.
    const processingDeck = (await makeDeck('Restart processing', { withSource: false })).deck;
    await claim(processingDeck, { status: 'processing', work: { availableAt: past, attempts: 1, token: 'crashed-p' } },
      { identity: { presentationId: String(processingDeck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion }, queuedAt: '2026-11-28T00:00:00.000Z' });
    startQualityAnalysis();
    assert.equal((await pollCurrent(processingDeck)).status, 'current');
    const resumed = await stored(processingDeck);
    assert.equal(resumed.qualityStatus, 'complete');
    assert.equal(resumed.qualityWork, undefined);

    // Interrupted between claim and commit (no lease): startup recovery fails it.
    const orphanDeck = (await makeDeck('Restart orphan', { withSource: false })).deck;
    await Presentation.updateOne(
      { _id: orphanDeck._id },
      { $set: { qualityStatus: 'processing', qualityJob: { identity: { presentationId: String(orphanDeck._id), presentationVersion: 0, sourceRevisions: [], analysisVersion }, queuedAt: '2026-11-28T00:00:00.000Z' } } },
    );
    const before = await stored(orphanDeck);
    assert.ok(await recoverStalePlanning() >= 1);
    const orphan = await stored(orphanDeck);
    assert.equal(orphan.qualityStatus, 'failed');
    assert.match(orphan.qualityError, /interrupted/i);
    assert.ok(!orphan.qualityReport);
    assert.deepEqual(orphan.updatedAt, before.updatedAt);
  });
});
