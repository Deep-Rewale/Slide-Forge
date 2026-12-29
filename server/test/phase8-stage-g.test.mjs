import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { access, rename, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import sharp from 'sharp';
import { collectImages, prepareImage } from '../src/services/visualAssets/imageProcessing.js';
import { pictureKey, placeOwnedPicture, recommendPictures } from '../src/services/presentation/design/ownedPictures.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';
import { makePictureInputs, makeStageG, uploadPictureInputs } from './stage-g-fixture.mjs';
import { digest } from '../src/services/visualAssets/policy.js';

test('raster policy validates signatures, decoded pixels, dimensions and local safe renditions', async () => {
  const alpha = await sharp({ create: { width: 420, height: 240, channels: 4, background: '#11223370' } }).png().toBuffer();
  const output = await prepareImage(alpha, 'image/png');
  assert.equal(output.export.contentType, 'image/png');
  assert.equal((await sharp(output.export.bytes).metadata()).hasAlpha, true);
  assert.equal(output.thumbnail.width, 224);
  await assert.rejects(prepareImage(alpha, 'image/jpeg'), /signature/);
  await assert.rejects(prepareImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" />')), /signature/);
  await assert.rejects(prepareImage(alpha.subarray(0, 27)));
  const wide = await sharp({ create: { width: 8200, height: 32, channels: 3, background: 'red' } }).png().toBuffer();
  await assert.rejects(prepareImage(wide), /dimensions/);
  const large = await sharp({ create: { width: 4000, height: 3500, channels: 3, background: 'red' } }).png().toBuffer();
  await assert.rejects(prepareImage(large), /pixel limit/i);
  const collection = collectImages();
  for (let index = 0; index < 20; index++) await collection.add(alpha, 'image/png');
  assert.equal(collection.entries.length, 12);
  assert.ok(collection.issues.length);
});

test('focal crop uses the shared frame, protects evidence, and explains recommendation reasons', () => {
  const asset = { width: 800, height: 400, classification: 'unknown', available: true,
    ref: { fileId: '700000000000000000000001', id: 'a'.repeat(32), revision: 1 }, locator: { kind: 'pdf', page: 2 },
    alt: 'Control station' };
  const box = { x: 1, y: .5, w: 3, h: 3 };
  const request = { fit: 'cover', focal: { x: 1, y: .5 }, purpose: 'illustrative' };
  assert.deepEqual(placeOwnedPicture(asset, request, box).source, { x: .5, y: 0, w: .5, h: 1 });
  assert.match(placeOwnedPicture(asset, { ...request, protected: { x: .1, y: .1, w: .1, h: .1 } }, box).diagnostic, /protected/);
  assert.match(placeOwnedPicture(asset, { ...request, purpose: 'evidence' }, box).diagnostic, /whole-image/);
  const slide = { title: 'Control station', sourceReferences: [{ fileId: asset.ref.fileId, refKey: 'pdf:p2' }] };
  const [ranked] = recommendPictures({ assets: [asset], slide, plan: { slides: [slide] }, frame: box });
  assert.equal(ranked.eligible, true);
  assert.ok(ranked.reasons.some((reason) => reason.includes('cited page')));
  assert.ok(ranked.reasons.some((reason) => reason.includes('authored')));
});

test('authenticated ingestion, immutable pictures, checkpoints, media dedup and worker/deletion fences',
  { skip: !mongoBinary, timeout: 90_000 }, async (t) => {
    const db = await startStageH(t);
    const { measurePresentationQuality } = await import('../src/services/presentation/quality/qualityEngine.js');
    const { default: catalog } = await import('../src/models/VisualAssetCatalog.js');
    const { default: storage } = await import('../src/services/storageService.js');
    const { route, deck, file, plan: original } = await db.createDeck();
    const ids = await uploadPictureInputs(db, await makePictureInputs());
    await db.Presentation.updateOne({ _id: deck._id }, { $set: { sourceFiles: [file._id, ...ids] } });
    const api = (method, suffix = '', body, actor) => db.request(method, `${route}${suffix}`, body, actor);
    const assets = (await api('GET', '/pictures')).data.assets;
    assert.equal(assets.length, 10, JSON.stringify(assets.map(({ locator, fileName }) => ({ locator, fileName }))));
    assert.deepEqual(new Set(assets.map(({ locator }) => locator.kind)), new Set(['upload', 'docx', 'pdf', 'pptx', 'xlsx']));
    assert.ok(assets.some(({ caption }) => caption === 'Figure 1. Prototype lamp on the workbench.'));
    assert.equal(assets.find(({ locator }) => locator.kind === 'xlsx').locator.row, 3);
    assert.doesNotMatch(JSON.stringify(assets), /storagePath|visuals\/|data:image/i);
    const byId = new Map(assets.map((asset) => [pictureKey(asset.ref), asset]));
    const plans = makeStageG(assets, { citation: original.slides[0].sourceReferences[0], fileId: String(file._id) });
    const slides = Object.values(plans).flatMap((plan) => plan.slides).map((slide, index) => ({ ...slide, slideNumber: index + 1 }));
    assert.equal(new Set(slides.map(({ design }) => design.theme.id)).size, 11);
    for (const slide of slides) {
      const scene = resolveDesignSlide(slide, { slides }, { visualAssets: byId });
      assert.equal(scene.elements.filter(({ kind }) => kind === 'image').length, slide.design.pictures?.placements.length ?? 0,
        `${slide.title} ${JSON.stringify(scene.diagnostics)}`);
    }
    const fullBleed = structuredClone(plans['editorial-and-cinematic'].slides[0]);
    fullBleed.design.pictures.placements[0].purpose = 'evidence';
    const evidenceScene = resolveDesignSlide(fullBleed, { slides: [fullBleed] }, { visualAssets: byId });
    assert.ok(evidenceScene.diagnostics.some(({ code }) => code === 'PICTURE_BLEED_FALLBACK'));
    assert.ok(evidenceScene.elements.some(({ kind, allowBleed }) => kind === 'image' && !allowBleed));
    const plan = plans['product-catalogue'];
    const routeFor = (ref, size = 'preview') => `/pictures/${pictureKey(ref)}/${size}`;
    const ref = plan.slides[0].design.pictures.placements[0].ref;
    const image = await api('GET', routeFor(ref));
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.equal(image.headers.get('cache-control'), 'private, no-store');
    assert.equal((await api('GET', routeFor(ref, 'original'))).status, 404);
    assert.equal((await api('GET', routeFor(ref), undefined, db.stranger)).status, 404);
    assert.equal((await api('GET', '/pictures', undefined, db.stranger)).status, 404);
    const { route: unselected } = await db.createDeck();
    assert.equal((await db.request('GET', `${unselected}${routeFor(ref)}`)).status, 404);
    const patch = (planVersion, presentationPlan) => api('PATCH', '', { planVersion, presentationPlan });
    assert.equal((await patch(0, plan)).status, 422);
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    const forged = structuredClone(plan);
    forged.slides[0].design.pictures.placements[0].ref.revision += 1;
    assert.equal((await patch(0, forged)).status, 422);
    const saved = await patch(0, plan);
    assert.equal(saved.status, 200, JSON.stringify(saved.error));
    const checkpoint = (await api('POST', '/versions', { planVersion: 1, name: 'Exact picture revisions' })).data.version;
    assert.ok(checkpoint);
    assert.equal((await api('GET', `/versions/${checkpoint.id}`)).data.visuals.length, 3);
    const ready = () => until(async () => (await api('GET', '/status')).data.status,
      ({ state }) => ['generated', 'failed'].includes(state));
    assert.equal((await api('POST', '/generate', { planVersion: 1 })).status, 202);
    const exported = await ready();
    assert.equal(exported.state, 'generated', exported.error);
    const fileBytes = (await api('GET', `/download?planVersion=1&jobId=${exported.artifact.jobId}`)).bytes;
    const zip = await JSZip.loadAsync(fileBytes);
    const media = zip.file(/^ppt\/media\/sf-/);
    assert.equal(media.length, 3);
    for (const part of media) assert.ok(part.name.includes(digest(await part.async('nodebuffer'))), 'Exact rendition checksum');
    const transparent = media.find(({ name }) => name.includes(assets.find(({ fileName }) => fileName === 'enclosure-study.webp').checksum));
    assert.equal((await sharp(await transparent.async('nodebuffer')).metadata()).hasAlpha, true);
    assert.match(await zip.file('ppt/slides/slide1.xml').async('string'), /<p:pic>/);
    assert.match(await zip.file('ppt/slides/slide2.xml').async('string'), /<a:srcRect /);
    assert.match(await zip.file('ppt/notesSlides/notesSlide1.xml').async('string'), /lamp-prototype\.png/);
    const extra = new FormData();
    extra.append('files', new Blob(['Independent scope\n'], { type: 'text/plain' }), 'unselected.txt');
    assert.equal((await db.request('POST', `/projects/${db.project._id}/files/upload`, extra)).status, 201);
    assert.equal((await api('GET', `/download?planVersion=1&jobId=${exported.artifact.jobId}`)).status, 200);

    const moved = structuredClone(plan);
    moved.slides[0].design.pictures.placements[0].ref = assets.find(({ fileName, caption }) => fileName === 'specimen-record.docx' && caption).ref;
    assert.equal((await patch(1, moved)).status, 200);
    const later = structuredClone(moved);
    later.slides[0].title = 'Revised Workbench Series';
    const prior = storage.writeGenerated;
    const stored = Promise.withResolvers(), released = Promise.withResolvers();
    storage.writeGenerated = async (...args) => {
      const key = await prior(...args);
      stored.resolve(key);
      await released.promise;
      return key;
    };
    let obsoleteKey;
    try {
      assert.equal((await api('POST', '/generate', { planVersion: 2 })).status, 202);
      obsoleteKey = await Promise.race([stored.promise, delay(7000, null, { ref: false })]);
      assert.ok(obsoleteKey, 'Worker reached storage');
      assert.equal((await patch(2, later)).status, 200);
    } finally { storage.writeGenerated = prior; released.resolve(); }
    await until(() => access(join(db.storage, obsoleteKey)).then(() => false, () => true), Boolean);
    assert.equal((await api('GET', `/download?planVersion=1&jobId=${exported.artifact.jobId}`)).status, 409);
    delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES;
    assert.equal((await api('POST', `/versions/${checkpoint.id}/restore`, { planVersion: 3, confirmed: true })).status, 200);
    const restored = (await api('GET')).data.presentation.plan;
    assert.deepEqual(restored.slides[0].design.pictures, plan.slides[0].design.pictures);
    const missing = measurePresentationQuality({ plan: restored, visualAssets: new Map() });
    assert.ok(missing.findings.some(({ issueType, evidence }) => issueType === 'missing-image' && evidence.diagnostic === 'MISSING_ASSET'));
    assert.equal((await db.request('POST', `/files/${ref.fileId}/reprocess`)).status, 202);
    await until(async () => (await db.request('GET', `/files/${ref.fileId}/status`)).data.status,
      ({ processingStatus }) => processingStatus === 'processed');
    const latest = (await api('GET', '/pictures')).data.assets.filter(({ ref: item }) => item.fileId === ref.fileId);
    assert.equal(latest.length, 2);
    assert.ok(latest.every(({ ref: item }) => item.id === ref.id));
    assert.ok(latest.some(({ ref: item }) => item.revision > ref.revision));
    assert.equal((await api('GET', routeFor(ref))).status, 200);
    assert.match((await api('GET', `/versions/${checkpoint.id}`)).data.sourceWarning, /source has changed/i);
    const meta = await catalog.findById(`${ref.fileId}:${ref.revision}`).lean();
    const key = meta.assets[0].renditions.export.key;
    const local = join(db.storage, key);
    await rename(local, `${local}.missing`);
    try {
      assert.equal((await api('POST', '/generate', { planVersion: 4 })).status, 202);
      const failed = await ready();
      assert.equal(failed.state, 'failed');
      assert.match(failed.error, /pinned image rendition is missing/i);
    } finally { await rename(`${local}.missing`, local); }
    assert.equal((await api('POST', '/generate', { planVersion: 4 })).status, 202);
    assert.equal((await ready()).state, 'generated');
    const containingExport = (await db.Presentation.findById(deck._id).select('generatedFilePath').lean()).generatedFilePath;
    await access(join(db.storage, containingExport));
    assert.equal((await db.request('DELETE', `/files/${ref.fileId}`)).status, 200);
    assert.equal((await api('GET', routeFor(ref))).status, 404);
    assert.equal(await catalog.countDocuments({ file: ref.fileId }), 0);
    await assert.rejects(access(local), { code: 'ENOENT' });
    await assert.rejects(access(join(db.storage, containingExport)), { code: 'ENOENT' });
    const orphan = await storage.writeVisual(`${ref.fileId}-${'d'.repeat(64)}.png`, Buffer.from('orphan fixture'));
    const orphanPath = join(db.storage, orphan);
    const old = new Date(Date.now() - 48 * 60 * 60_000);
    await utimes(orphanPath, old, old);
    const cleanup = (...args) => promisify(execFile)(process.execPath, ['scripts/storage-cleanup.mjs', ...args],
      { cwd: fileURLToPath(new URL('../', import.meta.url)), env: process.env });
    await cleanup();
    await access(orphanPath);
    await cleanup('--apply');
    await assert.rejects(access(orphanPath), { code: 'ENOENT' });
    const retained = restored.slides[2].design.pictures.placements[0].ref;
    assert.equal((await api('GET', routeFor(retained))).status, 200);
  });
