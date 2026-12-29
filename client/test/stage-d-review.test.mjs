import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { makePremiumPlan, fallbackPlan, pilotCsv } from '../../server/test/stage-d-fixture.mjs';
import { refinementPlan, refinementFallbacks, commonSource, genreSource } from '../../server/test/stage-d-refinement-fixture.mjs';
import { mongoBinary, startStageH, until } from '../../server/test/stage-h-fixture.mjs';
import { premiumWaves } from '../../server/src/services/presentation/design/premium/packages.js';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';
import { validateGeneratedPptx } from '../../server/src/services/presentation/pptx/pptxValidation.js';
import { stageEAtlas, stageEDense, stageEFallbackPrior, stageEFallbacks, stageESequence } from '../../server/test/stage-e-fixture.mjs';
import { makeStageF, stageFSource } from '../../server/test/stage-f-fixture.mjs';
import { makePictureInputs, makeStageG, uploadPictureInputs } from '../../server/test/stage-g-fixture.mjs';
import { pictureKey } from '../../server/src/services/presentation/design/ownedPictures.js';

const wave = Number(process.env.SLIDEFORGE_STAGE_D_WAVE ?? 0);
const destination = process.env.SLIDEFORGE_STAGE_D_REVIEW;
const output = destination ? resolve(destination) : null;
const profile = process.env.SLIDEFORGE_STAGE_D_PROFILE;
const advanced = profile?.startsWith('stage-e');
const visualizations = profile === 'stage-f';
const sourcePictures = profile === 'stage-g';
const stage = sourcePictures ? 'Stage G' : visualizations ? 'Stage F' : advanced ? 'Stage E' : 'Stage D';

test(`${stage} workspace and native export share each premium composition`,
  { skip: !mongoBinary, timeout: 300_000 }, async (t) => {
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    const db = await startStageH(t);
    const vite = await createServer({ server: { host: '127.0.0.1', port: 0, proxy: {
      '/api': { target: db.origin, changeOrigin: true },
    } }, logLevel: 'error' });
    await vite.listen();
    const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const { default: env } = await import('../../server/src/config/env.js');
    env.cors.origins.push(base);
    t.after(() => vite.close());
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL: base, viewport: { width: 1760, height: 1100 },
      deviceScaleFactor: profile ? 1.5 : 1, reducedMotion: 'reduce' });
    const [name, value] = db.cookieFor().split('=');
    await context.addCookies([{ name, value, url: base }]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(12_000);
    const canvas = page.locator('.deck-zoom-frame .deck-slide');
    const sidebar = page.getByLabel('Slide thumbnails');
    const manifest = [];
    const themes = wave ? premiumWaves[wave - 1] : premiumWaves.flat();
    assert.ok(themes?.length, 'A populated implementation wave is required.');

    async function review(theme, buildPlan, source = commonSource, { verifyContinuation = false, buildPrior, continueTable, pictureFiles } = {}) {
      const { deck, route, file, document, plan: starter } = await db.createDeck();
      const citation = { ...starter.slides[0].sourceReferences[0], fileName: source.name };
      await db.UploadedFile.updateOne({ _id: file._id }, { originalName: source.name });
      await db.DocumentContent.updateOne({ _id: document._id }, { fileName: source.name,
        tables: [{ name: source.grid, header: source.header, rows: source.rows }],
        textBlocks: [{ source: { format: 'csv', row: 2 }, type: 'text', text: source.rows[0].join(',') }],
      });
      await db.Presentation.updateOne({ _id: deck._id }, { $set: { 'plan.slides.$[].sourceReferences': [citation] } });
      const fileId = String(file._id);
      async function api(method, suffix, body, status = 200) {
        const result = await db.request(method, `${route}${suffix}`, body);
        assert.equal(result.status, status, `${theme}: ${JSON.stringify(result.error)}`);
        return result.data ?? result.bytes;
      }
      if (pictureFiles) await db.Presentation.updateOne({ _id: deck._id }, { $set: { sourceFiles: [fileId, ...pictureFiles] } });
      const pictures = pictureFiles ? (await api('GET', '/pictures')).assets : [];
      const visualAssets = new Map(pictures.map((asset) => [pictureKey(asset.ref), asset]));
      const plan = buildPlan({ fileId, citation, pictures });
      const planVersion = buildPrior ? (await api('PATCH', '', { planVersion: 0, presentationPlan: buildPrior(plan) })).presentation.planVersion : 0;
      let { presentation: saved } = await api('PATCH', '', { planVersion, presentationPlan: plan });
      if (sourcePictures && theme === 'product-catalogue') {
        await page.goto(route);
        await canvas.locator('img').first().waitFor();
        await page.getByRole('button', { name: 'Source pictures', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Picture use', { exact: true }).selectOption('illustrative');
        await dialog.getByLabel('Picture fit', { exact: true }).selectOption('cover');
        await dialog.getByText('Manual crop and protected region', { exact: true }).click();
        await dialog.getByRole('button', { name: 'Specify crop window' }).click();
        const crop = dialog.getByRole('group', { name: 'Source crop window (%)' });
        await crop.getByLabel('Left', { exact: true }).fill('20');
        await dialog.getByText('Keep the crop and protected region inside the source.').waitFor();
        assert.ok(await dialog.getByRole('button', { name: 'Apply picture changes' }).isDisabled());
        await crop.getByLabel('Width', { exact: true }).fill('80');
        await dialog.getByLabel('Horizontal focus').fill('0.8');
        assert.ok(await dialog.getByRole('button', { name: 'Apply picture changes' }).isEnabled());
        const recordPicture = pictures.find(({ fileName, caption }) => fileName === 'specimen-record.docx' && caption);
        await dialog.getByLabel('Available images').selectOption(pictureKey(recordPicture.ref));
        await dialog.getByRole('button', { name: 'Replace picture' }).click();
        await dialog.getByLabel('Caption', { exact: true }).fill('Replacement trial');
        if (output) {
          await mkdir(output, { recursive: true });
          await dialog.screenshot({ path: join(output, 'picture-editor.png') });
        }
        await dialog.getByRole('button', { name: 'Apply picture changes' }).click();
        const edited = await until(async () => (await api('GET', '')).presentation, ({ planVersion }) => planVersion === 2);
        assert.deepEqual(edited.plan.slides[0].design.pictures.placements[0].ref, recordPicture.ref);
        assert.equal(edited.plan.slides[0].design.slideId, plan.slides[0].design.slideId);
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        saved = await until(async () => (await api('GET', '')).presentation, ({ planVersion }) => planVersion === 3);
        assert.deepEqual(saved.plan.slides[0].design, plan.slides[0].design);
      }
      if (buildPrior) assert.deepEqual(saved.plan.slides.at(-1).textPlacement, plan.slides.at(-1).textPlacement);
      if (verifyContinuation || continueTable) {
        await page.goto(route);
        await canvas.waitFor();
        const count = plan.slides.length;
        async function applyOn(index, version) {
          await sidebar.getByRole('button').nth(index).click();
          await page.getByRole('button', { name: 'Review composition' }).click();
          await page.getByRole('button', { name: 'Preview continuation' }).click();
          if (output && (index === 0 || continueTable)) await page.getByRole('dialog')
            .screenshot({ path: join(output, 'continuation-review.png') });
          await page.getByRole('button', { name: 'Next part' }).click();
          await page.getByRole('region', { name: 'Continuation preview' }).getByText('Part 2 of', { exact: false }).first().waitFor();
          assert.equal((await api('GET', '')).presentation.planVersion, version);
          const committed = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.ok());
          await page.getByRole('button', { name: 'Apply continuation' }).click();
          await committed;
          await page.getByRole('dialog').waitFor({ state: 'hidden' });
          return (await api('GET', '')).presentation;
        }
        if (continueTable) {
          const index = plan.slides.findIndex(({ title }) => title === continueTable);
          saved = await applyOn(index, saved.planVersion);
          const tablePages = saved.plan.slides.filter(({ design }) => design.material?.page?.root === plan.slides[index].design.slideId);
          assert.deepEqual(tablePages.flatMap(({ tableData }) => tableData.rows), plan.slides[index].tableData.rows);
          for (const { tableData } of tablePages) assert.deepEqual(tableData.header, plan.slides[index].tableData.header);
        } else {
        const split = await applyOn(0, 1);
        assert.ok(split.plan.slides.length > count);
        const textPages = split.plan.slides.filter(({ design }) => design.material?.page?.root === plan.slides[0].design.slideId);
        assert.equal(textPages.map(({ bodyContent }) => bodyContent).join(''), plan.slides[0].bodyContent);
        assert.deepEqual(textPages.flatMap(({ keyPoints }) => keyPoints), plan.slides[0].keyPoints);
        await api('PATCH', '', { planVersion: 1, presentationPlan: plan }, 409);
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await until(async () => (await api('GET', '')).presentation, ({ planVersion }) => planVersion === 3);
        assert.equal(await sidebar.getByRole('button').count(), count);
        await page.getByRole('button', { name: 'Redo', exact: true }).click();
        await until(async () => (await api('GET', '')).presentation, ({ planVersion }) => planVersion === 4);
        saved = await applyOn(textPages.length, 4);
        const tablePages = saved.plan.slides.filter(({ design }) => design.material?.page?.root === plan.slides[1].design.slideId);
        assert.deepEqual(tablePages.flatMap(({ tableData }) => tableData.rows), plan.slides[1].tableData.rows);
        for (const { tableData } of tablePages) assert.deepEqual(tableData.header, plan.slides[1].tableData.header);
        }
      }
      const reviewVersion = saved.planVersion;
      const checkpoint = await api('POST', '/versions', { planVersion: reviewVersion, name: `${stage} review` }, 201);
      const snapshot = await api('GET', `/versions/${checkpoint.version.id}`);
      assert.deepEqual(snapshot.version.plan.slides.map(({ design }) => design), saved.plan.slides.map(({ design }) => design));
      await api('POST', '/generate', { planVersion: reviewVersion }, 202);
      const exported = await until(async () => (await api('GET', '/status')).status,
        ({ state }) => ['generated', 'failed'].includes(state));
      assert.equal(exported.state, 'generated', exported.error);
      assert.equal(exported.artifact.versionId, checkpoint.version.id);
      const bytes = await api('GET', `/download?planVersion=${reviewVersion}&jobId=${exported.artifact.jobId}`);
      const validation = await validateGeneratedPptx(bytes, { expectedSlideCount: saved.plan.slides.length });
      assert.ok(validation.ok, validation.errors.join('\n'));
      if (output) {
        await mkdir(join(output, 'decks'), { recursive: true });
        await mkdir(join(output, 'browser', theme), { recursive: true });
        await writeFile(join(output, 'decks', `${theme}.pptx`), bytes);
      }
      await page.goto(route);
      await canvas.waitFor().catch(async (error) => {
        const text = await page.locator('body').innerText();
        throw new Error(`${theme}: workspace did not show the slide.\n${errors.join('\n')}\n${text.slice(0, 1200)}`, { cause: error });
      });
      const slides = [];
      for (const [index, slide] of saved.plan.slides.entries()) {
        const drawStarted = performance.now();
        await sidebar.getByRole('button').nth(index).click();
        const scene = resolveDesignSlide(slide, saved.plan, { visualAssets });
        if (sourcePictures && scene?.elements.some(({ kind }) => kind === 'image')) {
          await canvas.getByRole('img').first().waitFor();
          const images = canvas.locator('img');
          const expected = scene.elements.filter(({ kind }) => kind === 'image').length;
          await images.nth(expected - 1).waitFor();
          for (const image of await images.all()) await image.evaluate((node) => node.decode());
          assert.equal(await images.count(), expected);
          scene.previewWaitMs = Math.round(performance.now() - drawStarted);
        }
        assert.equal(await canvas.getAttribute('data-resolved-layout'), scene?.layout.id ?? null);
        if (scene) {
          for (const element of scene.elements.filter(({ role }) => role !== 'decoration')) {
            const actual = await canvas.locator(`[data-element-id="${element.id}"]`).boundingBox();
            const frame = await canvas.boundingBox();
            assert.ok(Math.abs((actual.x - frame.x) / frame.width - element.box.x / scene.canvas.width) < .004);
            if (profile) {
              assert.ok(Math.abs((actual.y - frame.y) / frame.height - element.box.y / scene.canvas.height) < .004, `${theme}/${element.slot}`);
              assert.ok(Math.abs(actual.width / frame.width - element.box.w / scene.canvas.width) < .004, `${theme}/${element.slot}`);
              assert.ok(Math.abs(actual.height / frame.height - element.box.h / scene.canvas.height) < .004, `${theme}/${element.slot}`);
            }
          }
          for (const image of await canvas.locator('img').all()) await image.evaluate((node) => node.decode());
          if (profile) {
            const expected = scene.elements.filter(({ kind, typography }) => kind === 'text' && typography.fallback)
              .map(({ typography }) => `${typography.weight} 20px "SlideForge ${typography.face}"`);
            const loaded = await canvas.evaluate(async (_, faces) => (await Promise.all(
              [...new Set(faces)].map((font) => document.fonts.load(font)))).every((list) => list.some(({ status }) => status === 'loaded')), expected);
            assert.equal(loaded, true, `${theme}/${slide.type}: pinned web fonts`);
          }
        }
        if (output) await canvas.screenshot({ path: join(output, 'browser', theme, `slide-${String(index + 1).padStart(2, '0')}.png`) });
        slides.push({ type: slide.type, layout: scene?.layout.id ?? null, diagnostics: scene?.diagnostics ?? [], ...((advanced || visualizations || sourcePictures) && {
          requested: scene?.requestedLayout?.id ?? scene?.layout.id,
          family: scene?.composition ?? 'D.1 signature', page: slide.design.material?.page,
          native: scene?.elements.filter(({ kind, style }) => ['image', 'table', 'chart'].includes(kind)
            || visualizations && style?.geometry === 'connector').map(({ id, kind, data, asset, chartType, style, box, crop }) => ({
            name: `sf:${id}`, kind, ...(kind === 'chart' && { series: data.series, categories: data.categories }),
            ...(kind === 'table' && { rows: [data.header, ...data.rows] }), ...(asset && { asset: asset.id }),
            ...((visualizations || sourcePictures) && kind === 'chart' && { chartType, xValues: data.xValues }),
            ...(visualizations && style?.geometry === 'connector' && { box, dx: style.dx, dy: style.dy }),
            ...(sourcePictures && asset?.ref && { box, crop, alt: asset.alt, ref: asset.ref, checksum: asset.checksum }),
          })),
          citation: scene?.elements.find(({ slot }) => slot === 'footer')?.text,
          ...(visualizations && { title: slide.title, visualization: scene?.visualizationReview }),
          ...(sourcePictures && { title: slide.title, themePin: slide.design.theme, previewWaitMs: scene.previewWaitMs,
            credits: scene.elements.filter(({ role }) => role === 'credit').map(({ id, fit }) => ({ name: `sf:${id}`, text: fit.lines.join(' ') })) }),
        }) });
      }
      if (verifyContinuation || continueTable) {
        const reset = await api('PATCH', '', { planVersion: reviewVersion, presentationPlan: plan });
        await api('GET', `/download?planVersion=${reviewVersion}&jobId=${exported.artifact.jobId}`, undefined, 409);
        const historical = await api('GET', `/versions/${checkpoint.version.id}`);
        assert.deepEqual(historical.version.plan.slides.map(({ design }) => design), saved.plan.slides.map(({ design }) => design));
        const restored = await api('POST', `/versions/${checkpoint.version.id}/restore`, {
          planVersion: reset.presentation.planVersion, confirmed: true,
        });
        assert.deepEqual(restored.presentation.plan.slides.map(({ design }) => design), saved.plan.slides.map(({ design }) => design));
        await api('GET', `/download?planVersion=${reviewVersion}&jobId=${exported.artifact.jobId}`, undefined, 409);
      }
      if (buildPrior) {
        await sidebar.getByRole('button').first().click();
        await page.getByRole('button', { name: 'Review composition' }).click();
        const dialog = page.getByRole('dialog');
        const picker = dialog.getByLabel('Compare a layout');
        await picker.selectOption('e-cinematic-reveal');
        await dialog.getByText('This composition requires one approved picture.').waitFor();
        if (output) await dialog.screenshot({ path: join(output, 'composition-review.png') });
        await picker.selectOption('e-cinematic-statement');
        const changed = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.ok());
        await dialog.getByRole('button', { name: 'Use this layout' }).click();
        await changed;
        await dialog.waitFor({ state: 'hidden' });
        assert.equal((await api('GET', '')).presentation.plan.slides[0].design.layout.id, 'e-cinematic-statement');
      }
      const chart = saved.plan.slides[7]?.chartData;
      manifest.push({ theme, slides, bytes: bytes.length, charts: validation.info.charts, workbooks: validation.info.embeddedWorkbooks,
        warnings: exported.warnings, ...(profile && {
          values: chart?.series[0].values,
          source: source.name,
          themePin: saved.plan.slides[0].design.theme,
        }) });
      assert.deepEqual(errors, []);
    }

    if (sourcePictures) {
      const inputs = await makePictureInputs();
      const ingestStarted = performance.now();
      const pictureFiles = await uploadPictureInputs(db, inputs);
      const ingestMs = Math.round(performance.now() - ingestStarted);
      for (const name of ['product-catalogue', 'document-figures-and-technical', 'editorial-and-cinematic']) {
        await review(name, ({ pictures, ...source }) => makeStageG(pictures, source)[name], commonSource, { pictureFiles });
      }
      if (output) {
        await mkdir(join(output, 'sources'), { recursive: true });
        for (const [name, , bytes] of inputs) await writeFile(join(output, 'sources', name), bytes);
        const { deck, route, plan, file } = await db.createDeck();
        await db.Presentation.updateOne({ _id: deck._id }, { $set: { sourceFiles: [file._id, ...pictureFiles] } });
        const { assets } = (await db.request('GET', `${route}/pictures`)).data;
        const byKey = new Map(assets.map((asset) => [pictureKey(asset.ref), asset]));
        const sources = makeStageG(assets, { fileId: String(file._id), citation: plan.slides[0].sourceReferences[0] });
        const library = [...sources['document-figures-and-technical'].slides,
          ...sources['product-catalogue'].slides, ...sources['editorial-and-cinematic'].slides]
          .filter(({ design }) => design.pictures);
        const profiles = [];
        let version = 0;
        for (const count of [24, 60]) {
          const slides = Array.from({ length: count }, (_, index) => {
            const slide = library[index % library.length];
            return { ...slide, slideNumber: index + 1, design: { ...slide.design, slideId: randomUUID() } };
          });
          const presentationPlan = { title: `Stage G image-heavy ${count}`, estimatedSlideCount: count, slides };
          const resolveSamples = [];
          for (let run = 0; run < 6; run++) {
            const started = performance.now();
            for (const slide of slides) resolveDesignSlide(slide, presentationPlan, { visualAssets: byKey });
            if (run) resolveSamples.push(performance.now() - started);
          }
          const payload = { planVersion: version, presentationPlan };
          const saved = await db.request('PATCH', route, payload);
          assert.equal(saved.status, 200, JSON.stringify(saved.error));
          version = saved.data.presentation.planVersion;
          const checkpoint = await db.request('POST', `${route}/versions`, { planVersion: version, name: `Image-heavy ${count}` });
          assert.equal(checkpoint.status, 201);
          const state = await db.Presentation.collection.findOne({ _id: deck._id }, { projection: {
            versionHistory: { $elemMatch: { id: checkpoint.data.version.id } },
          } });
          const started = performance.now();
          assert.equal((await db.request('POST', `${route}/generate`, { planVersion: version })).status, 202);
          const exported = await until(async () => (await db.request('GET', `${route}/status`)).data.status,
            ({ state }) => ['generated', 'failed'].includes(state));
          const apiWorkerMs = Math.round(performance.now() - started);
          assert.equal(exported.state, 'generated', exported.error);
          const pptx = await db.request('GET', `${route}/download?planVersion=${version}&jobId=${exported.artifact.jobId}`);
          assert.equal(pptx.status, 200);
          const verified = await validateGeneratedPptx(pptx.bytes, { expectedSlideCount: count });
          assert.equal(verified.ok, true, verified.errors.join('\n'));
          profiles.push({ slides: count, picturePlacements: slides.reduce((sum, { design }) => sum + design.pictures.placements.length, 0),
            medianResolveMs: Number(resolveSamples.sort((a, b) => a - b)[2].toFixed(1)), apiWorkerMs,
            requestBytes: Buffer.byteLength(JSON.stringify(payload)), checkpointBytes: Buffer.byteLength(JSON.stringify(state.versionHistory[0])),
            pptxBytes: pptx.bytes.length, distinctMedia: verified.info.media, peakProcessMiB: Math.round(process.resourceUsage().maxRSS / 1024) });
        }
        const storageDir = join(db.storage, 'visuals');
        const stored = await Promise.all((await readdir(storageDir)).map((name) => stat(join(storageDir, name))));
        const pictureMeasurement = { ingestMs, sources: inputs.length, sourceBytes: inputs.reduce((sum, [, , bytes]) => sum + bytes.length, 0),
          assets: assets.length, renditionObjects: stored.length, renditionBytes: stored.reduce((sum, entry) => sum + entry.size, 0),
          previewMs: manifest.flatMap(({ slides }) => slides.map(({ previewWaitMs }) => previewWaitMs).filter(Number.isFinite)), profiles };
        await writeFile(join(output, 'measurements.json'), `${JSON.stringify(pictureMeasurement, null, 2)}\n`);
      }
    } else if (visualizations) {
      const source = stageFSource();
      for (const name of Object.keys(makeStageF())) {
        await review(name, (options) => makeStageF(options)[name], source,
          { ...(name === 'finance' && { continueTable: 'Reconciliation register' }) });
      }
      if (output) await writeFile(join(output, source.name), `${source.csv}\n`);
    } else if (advanced) {
      if (profile === 'stage-e-atlas') {
        await review('family-atlas', stageEAtlas);
      } else if (profile === 'stage-e-proofs') {
        await review('family-atlas', stageEAtlas);
        await review('dense-original', stageEDense);
        await review('dense-continuation', stageEDense, commonSource, { verifyContinuation: true });
        await review('composition-fallbacks', stageEFallbacks, commonSource, { buildPrior: stageEFallbackPrior });
      } else {
        const genre = profile === 'stage-e-genre';
        for (const theme of themes) {
          const source = genre ? genreSource(theme) : commonSource;
          await review(genre ? `${theme}-genre` : theme, (options) => stageESequence(theme, options, genre), source);
          if (output && genre) await writeFile(join(output, source.name), `${source.csv}\n`);
        }
      }
    } else if (profile === 'fallback') {
      await review('fallback-proof', refinementFallbacks);
    } else if (profile) {
      assert.ok(['refinement', 'genre', 'portable'].includes(profile), 'Unsupported review profile.');
      for (const theme of themes) {
        const genre = profile === 'genre';
        const source = genre ? genreSource(theme) : commonSource;
        const name = genre ? `${theme}-genre` : profile === 'portable' ? `${theme}-portable` : theme;
        await review(name, (options) => refinementPlan(theme, { ...options, portable: profile === 'portable' }, genre), source);
        if (output && genre) await writeFile(join(output, source.name), `${source.csv}\n`);
      }
    } else {
      for (const theme of themes) await review(theme, (options) => makePremiumPlan(theme, options));
    }
    if (wave <= 1 && !profile) {
      await review('legacy-brief', (options) => makePremiumPlan(null, options));
      await review('fallback-proof', (options) => {
        const plan = fallbackPlan();
        for (const slide of plan.slides) {
          if (slide.chartData?.source) slide.chartData.source.fileId = options.fileId;
          if (slide.sourceReferences.length) slide.sourceReferences = [options.citation];
        }
        return plan;
      });
    }
    if (output) {
      await writeFile(join(output, `${profile ?? 'wave'}-${wave || 'all'}.json`), JSON.stringify(manifest, null, 2));
      if (!visualizations && !sourcePictures) await writeFile(join(output, 'pilot-log.csv'), `${pilotCsv}\n`);
    }
  });
