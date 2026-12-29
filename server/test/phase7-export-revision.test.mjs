import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import JSZip from 'jszip';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';

test('Stage H revision-bound export publication and downloads', { skip: !mongoBinary, timeout: 60_000 }, async (t) => {
  const { request, createDeck, Presentation, DocumentContent, stranger } = await startStageH(t);
  const { default: storage } = await import('../src/services/storageService.js');
  const { artifactChecksum } = await import('../src/services/presentation/exportIdentity.js');
  const get = (path) => request('GET', path);
  const state = async (path) => (await get(`${path}/status`)).data?.status;
  const generate = (path, planVersion) => request('POST', `${path}/generate`, { planVersion });
  const completed = (path) => until(() => state(path), (value) => value?.state === 'generated');

  await t.test('coherent inputs, separate IDs, integrity, owner isolation, and native OOXML', async () => {
    const { route, plan, document } = await createDeck();
    const { data: { version } } = await request('POST', `${route}/versions`, { planVersion: 0, name: 'Ready to export' });
    const { data: { presentation: queued } } = await generate(route, 0);
    assert.match(queued.generation.jobId, /^[a-f\d-]{36}$/);
    const result = await completed(route);
    const { artifact } = result;
    assert.equal(artifact.jobId, queued.generation.jobId);
    assert.notEqual(artifact.artifactId, artifact.jobId);
    assert.equal(artifact.versionId, version.id);
    assert.equal(artifact.planVersion, 0);
    assert.equal(artifact.sourceRevisions[0].documentId, String(document._id));
    assert.equal(artifact.theme, 'professional');
    assert.match(artifact.snapshotHash, /^[a-f\d]{64}$/);
    const path = `${route}/download?planVersion=0&jobId=${artifact.jobId}`;
    assert.equal((await request('GET', path, undefined, stranger)).status, 404);
    assert.equal((await get(`${route}/download?jobId=${randomUUID()}`)).status, 409);
    const downloaded = await get(path);
    assert.equal(downloaded.status, 200);
    assert.equal(artifactChecksum(downloaded.bytes), artifact.sha256);
    const zip = await JSZip.loadAsync(downloaded.bytes);
    const slide = (number) => zip.file(`ppt/slides/slide${number}.xml`).async('string');
    assert.match(await slide(2), new RegExp(plan.slides[1].title));
    assert.match(await slide(2), /Sources?:.*revenue\.csv/);
    assert.match(await slide(4), /<c:chart /);
    assert.match(await slide(5), /<a:tbl>/);
    assert.ok(Object.keys(zip.files).some((name) => name.startsWith('ppt/embeddings/') && name.endsWith('.xlsx')));
    assert.match(await zip.file('ppt/notesSlides/notesSlide2.xml').async('string'), /Keep this delivery note/);
    assert.equal((await get(`${route}/export-review`)).data.exportReview.hasFile, true);
    await DocumentContent.updateOne({ _id: document._id }, { $inc: { processingRevision: 1 } });
    assert.equal((await state(route)).state, 'stale');
    assert.equal((await get(path)).status, 409);
    assert.equal((await generate(route, 0)).status, 202);
    const replaced = await completed(route);
    assert.notEqual(replaced.artifact.jobId, artifact.jobId);
    assert.equal((await get(path)).status, 409);
    assert.equal((await get(`${route}/download?planVersion=0`)).status, 200);
  });

  await t.test('a competing save after storage write cannot publish a stale artifact; rebuild supersedes the prior export', async () => {
    const { route, deck, plan } = await createDeck();
    assert.equal((await generate(route, 0)).status, 202);
    const older = await completed(route);
    const oldPath = (await Presentation.findById(deck._id).lean()).generatedFilePath;
    assert.equal((await request('PATCH', route, { planVersion: 0, theme: 'dark' })).status, 200);
    const writer = storage.writeGenerated;
    const written = Promise.withResolvers();
    const publish = Promise.withResolvers();
    storage.writeGenerated = async (...args) => {
      const key = await writer(...args);
      written.resolve(key);
      await publish.promise;
      return key;
    };
    let cancelledKey;
    try {
      assert.equal((await generate(route, 1)).status, 202);
      cancelledKey = await Promise.race([written.promise, delay(6000, undefined, { ref: false }).then(() => assert.fail('Render never reached storage'))]);
      assert.notEqual(cancelledKey, oldPath);
      const updated = await request('PATCH', route, { planVersion: 1, presentationPlan: { ...plan, title: 'Latest edit' } });
      assert.equal(updated.status, 200, JSON.stringify(updated.error));
      assert.equal(updated.data.presentation.status, 'planned');
      assert.equal(updated.data.presentation.planVersion, 2);
      assert.equal((await get(`${route}/download`)).status, 409);
      assert.ok(await storage.read(oldPath, 1024 * 1024));
    } finally {
      storage.writeGenerated = writer;
      publish.resolve();
    }
    await until(async () => {
      try { await storage.read(cancelledKey, 1024 * 1024); return false; } catch (error) { return error.code === 'ENOENT'; }
    }, Boolean);
    const stillOld = await Presentation.findById(deck._id).select('+exportArtifact +exportJob').lean();
    assert.equal(stillOld.exportJob, undefined);
    assert.equal(stillOld.exportArtifact.jobId, older.artifact.jobId);
    assert.equal((await generate(route, 1)).status, 409);
    assert.equal((await generate(route, 2)).status, 202);
    const fresh = await completed(route);
    assert.equal(fresh.generatedPlanVersion, 2);
    assert.equal(fresh.artifact.theme, 'dark');
    const download = await get(`${route}/download?planVersion=2&jobId=${fresh.artifact.jobId}`);
    const zip = await JSZip.loadAsync(download.bytes);
    assert.match(await zip.file('docProps/core.xml').async('string'), /Latest edit/);
    await assert.rejects(storage.read(oldPath, 1024 * 1024), { code: 'ENOENT' });
  });

  await t.test('download rechecks the revision after storage read and corrupt bytes fail integrity validation', async () => {
    const { route } = await createDeck();
    assert.equal((await generate(route, 0)).status, 202);
    await completed(route);
    const reader = storage.read;
    storage.read = async () => Buffer.from('corrupt');
    try {
      assert.equal((await get(`${route}/download`)).status, 503);
    } finally {
      storage.read = reader;
    }
    assert.equal((await state(route)).state, 'failed');
    assert.equal((await generate(route, 0)).status, 202, 'the owner can rebuild a corrupt artifact at the same revision');
    await completed(route);
    const reading = Promise.withResolvers();
    const resume = Promise.withResolvers();
    storage.read = async (...args) => {
      const bytes = await reader(...args);
      reading.resolve();
      await resume.promise;
      return bytes;
    };
    const response = get(`${route}/download`);
    try {
      await reading.promise;
      assert.equal((await request('PATCH', route, { planVersion: 0, theme: 'dark' })).status, 200);
    } finally {
      storage.read = reader;
      resume.resolve();
    }
    assert.equal((await response).status, 409);
  });
});
