import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Presentation from '../src/models/Presentation.js';
import DocumentContent from '../src/models/DocumentContent.js';
import { analyzeSavedPresentation, getQualityReportState } from '../src/services/presentation/quality/qualityService.js';

const binary = process.env.MONGOMS_SYSTEM_BINARY
  || (process.platform === 'win32' ? fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url)) : '');

test('persists current analysis, then detects source reprocessing and plan edits without touching export state',
  { skip: !binary, timeout: 25_000 }, async (t) => {
    const instance = await MongoMemoryServer.create({ binary: { systemBinary: binary } });
    t.after(async () => {
      await mongoose.disconnect();
      await instance.stop();
    });
    await mongoose.connect(instance.getUri('slideforge_quality'), { autoIndex: false });
    const id = () => new mongoose.Types.ObjectId();
    const project = id();
    const file = id();
    const source = await DocumentContent.create({ project, file, fileName: 'summary.csv',
      fileType: 'csv', processingRevision: 1, tables: [{ header: ['Month', 'Count'], rows: [['Jan', '2'], ['Feb', '3']] }] });
    const deck = await Presentation.create({
      project, owner: id(), title: 'Legacy deck', status: 'generated', sourceFiles: [file],
      plan: { title: 'Legacy deck', slides: [{ type: 'chart', title: 'Monthly counts', keyPoints: [], sourceReferences: [] }] },
      generatedFilePath: 'generated/fixture.pptx', generatedPlanVersion: 0,
    });
    // Simulate records written before planVersion was introduced.
    await Presentation.collection.updateOne({ _id: deck._id }, { $unset: { planVersion: 1 } });
    const snapshot = () => Presentation.findById(deck._id).select('+qualityReport').lean();
    const initial = await snapshot();
    assert.deepEqual(await getQualityReportState(initial), { status: 'not_analyzed', report: null });
    const first = await analyzeSavedPresentation(initial);
    assert.equal(first.presentationVersion, 0);
    assert.equal(first.sourceRevisions[0].documentId, String(source._id));
    assert.equal(first.sourceRevisions[0].processingRevision, 1);
    assert.ok(!first.findings.some(({ issueType }) => issueType === 'missing-chart-data'));
    assert.ok(!(await Presentation.findById(deck._id).lean()).qualityReport);
    const saved = await snapshot();
    assert.deepEqual(saved.updatedAt, initial.updatedAt);
    assert.equal(saved.generatedFilePath, initial.generatedFilePath);
    assert.equal(saved.generatedPlanVersion, 0);
    assert.deepEqual(await getQualityReportState(saved), { status: 'current', report: first });
    assert.deepEqual(await analyzeSavedPresentation(saved, { now: new Date('2026-12-01T00:00:00Z') }), first);

    await DocumentContent.updateOne({ _id: source._id }, { $set: { processingRevision: 2, tables: [] } });
    assert.deepEqual(await getQualityReportState(saved), { status: 'stale', report: null });
    const updated = await analyzeSavedPresentation(saved);
    assert.equal(updated.presentationVersion, 0);
    assert.equal(updated.sourceRevisions[0].processingRevision, 2);
    assert.ok(updated.findings.some(({ issueType }) => issueType === 'missing-chart-data'));

    await Presentation.updateOne({ _id: deck._id }, { $inc: { planVersion: 1 } });
    assert.deepEqual(await getQualityReportState(await snapshot()), { status: 'stale', report: null });
    await assert.rejects(analyzeSavedPresentation(initial), { statusCode: 409 });
    const next = await analyzeSavedPresentation(await snapshot());
    assert.equal(next.presentationVersion, 1);
    await DocumentContent.deleteOne({ _id: source._id });
    assert.deepEqual(await getQualityReportState(await snapshot()), { status: 'stale', report: null });
  });
