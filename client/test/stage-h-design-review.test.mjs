import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mongoBinary, startStageH, until } from '../../server/test/stage-h-fixture.mjs';
import { designFinanceInput } from '../../server/test/stage-h-design-fixtures.mjs';
import { makePictureInputs, uploadPictureInputs } from '../../server/test/stage-g-fixture.mjs';
import { makeStageF } from '../../server/test/stage-f-fixture.mjs';
import { pinE, stageEPlan } from '../../server/test/stage-e-fixture.mjs';
import { pictureKey } from '../../server/src/services/presentation/design/ownedPictures.js';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';
import { validateGeneratedPptx } from '../../server/src/services/presentation/pptx/pptxValidation.js';

const destination = process.env.SLIDEFORGE_STAGE_H_REVIEW;
const output = destination && resolve(destination);

test('Stage H document genres, design review, Undo/Redo and native API exports',
  { skip: !mongoBinary, timeout: 240_000 }, async (t) => {
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    const db = await startStageH(t);
    const vite = await createServer({ server: { host: '127.0.0.1', port: 0,
      proxy: { '/api': { target: db.origin, changeOrigin: true } } }, logLevel: 'error' });
    await vite.listen();
    t.after(() => vite.close());
    const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const { default: env } = await import('../../server/src/config/env.js');
    env.cors.origins.push(base);
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL: base, viewport: { width: 1760, height: 1120 },
      deviceScaleFactor: 1.4, reducedMotion: 'reduce' });
    const [cookie, value] = db.cookieFor().split('=');
    await context.addCookies([{ name: cookie, value, url: base }]);
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const canvas = page.locator('.deck-zoom-frame .deck-slide');
    const sidebar = page.getByLabel('Slide thumbnails');
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const manifest = [];
    const { default: mock } = await import('../../server/src/services/ai/providers/mockProvider.js');
    const { default: ApiError } = await import('../../server/src/utils/ApiError.js');
    const inputs = [...await makePictureInputs(), await designFinanceInput()];
    const files = await uploadPictureInputs(db, inputs);
    const idOf = (name) => files[inputs.findIndex(([file]) => file === name)];
    const csv = new FormData();
    for (const [name, type, contents] of [
      ['operating-report.txt', 'text/plain', 'The operations committee reviewed field capacity and service performance.\nThe pilot covered the north depot and the central service desk.\nThe decision is to continue monitoring both sites.'],
      ['startup-pitch.txt', 'text/plain', 'A tool for inventory reconciliation reduces repeated entry at a workshop.\nThe pilot serves two workshop managers.\nThe team proposes a staged regional trial.'],
      ['campaign-brief.txt', 'text/plain', 'The campaign introduces a workbench lighting collection.\nStorefront displays and a printed field guide preview the range.\nThe team will compare distribution outcomes before expansion.'],
    ]) csv.append('files', new Blob([contents], { type }), name);
    const uploaded = await db.request('POST', `/projects/${db.project._id}/files/upload`, csv);
    assert.equal(uploaded.status, 201);
    const extras = Object.fromEntries(await Promise.all(uploaded.data.files.map(async ({ id, originalName }) => {
      await until(async () => (await db.request('GET', `/files/${id}/status`)).data.status, (file) => file.processingStatus === 'processed');
      return [originalName, id];
    })));

    async function api(method, route, body, expected = 200) {
      const result = await db.request(method, route, body);
      assert.equal(result.status, expected, `${route} ${JSON.stringify(result.error)}`);
      return result.data ?? result.bytes;
    }
    const getDeck = async (route) => (await api('GET', route)).presentation;
    const jobReady = (route) => until(() => api('GET', `${route}/design-recommendation?preview=1`),
      ({ status }) => ['ready', 'failed', 'stale'].includes(status));

    async function makeDeck(request) {
      const created = (await api('POST', `/projects/${db.project._id}/presentation-plan`, request, 202)).presentation;
      const route = `/presentations/${created.id}`;
      const saved = await until(() => getDeck(route), ({ status }) => status !== 'analyzing');
      assert.equal(saved.status, 'planned', saved.processingError);
      return { route, saved };
    }

    async function exportDeck(route, saved) {
      const started = performance.now();
      await api('POST', `${route}/generate`, { planVersion: saved.planVersion }, 202);
      const status = await until(async () => (await api('GET', `${route}/status`)).status, ({ state }) => ['generated', 'failed'].includes(state));
      assert.equal(status.state, 'generated', status.error);
      const bytes = await api('GET', `${route}/download?planVersion=${saved.planVersion}&jobId=${status.artifact.jobId}`);
      const exportMs = Math.round(performance.now() - started);
      const verification = await validateGeneratedPptx(bytes, { expectedSlideCount: saved.plan.slides.length });
      assert.ok(verification.ok, verification.errors.join('\n'));
      return { status, bytes, exportMs, verification };
    }

    async function capture(name, route, saved, recommendation, measured) {
      const { status, bytes, exportMs, verification } = await exportDeck(route, saved);
      const assets = new Map((await api('GET', `${route}/pictures`)).assets.map((asset) => [pictureKey(asset.ref), asset]));
      await page.goto(route);
      await canvas.waitFor();
      const slides = [];
      let layoutsMs = 0;
      if (output) {
        await mkdir(join(output, 'decks'), { recursive: true });
        await mkdir(join(output, 'browser', name), { recursive: true });
        await writeFile(join(output, 'decks', `${name}.pptx`), bytes);
      }
      for (const [index, slide] of saved.plan.slides.entries()) {
        await sidebar.getByRole('button').nth(index).click();
        const tick = performance.now();
        const scene = resolveDesignSlide(slide, saved.plan, { visualAssets: assets });
        layoutsMs += performance.now() - tick;
        assert.equal(await canvas.getAttribute('data-resolved-layout'), scene?.layout.id ?? null);
        const elements = scene?.elements ?? [];
        const native = elements.flatMap(({ id, kind, asset, box, crop, style, data, chartType }) => {
          const identifier = { name: `sf:${id}`, kind };
          if (kind === 'image') return [{ ...identifier, box, crop, alt: asset.alt, ref: asset.ref }];
          if (kind === 'table') return [{ ...identifier, rows: [data.header, ...data.rows] }];
          if (kind === 'chart') return [{ ...identifier, categories: data.categories, series: data.series, xValues: data.xValues, chartType }];
          if (style?.geometry === 'connector') return [{ ...identifier, box, dx: style.dx, dy: style.dy }];
          return [];
        });
        const count = native.filter(({ kind }) => kind === 'image').length;
        if (count) {
          const images = canvas.locator('img');
          await images.nth(count - 1).waitFor();
          for (const image of await images.all()) await image.evaluate((element) => element.decode());
        }
        if (output) await canvas.screenshot({ path: join(output, 'browser', name, `slide-${String(index + 1).padStart(2, '0')}.png`) });
        slides.push({ title: slide.title, type: slide.type, layout: scene?.layout.id, theme: slide.design?.theme.id, native,
          citation: elements.find(({ slot }) => slot === 'footer')?.text,
          credits: elements.filter(({ role }) => role === 'credit').map(({ id, fit }) => ({ name: `sf:${id}`, text: fit.lines.join(' ') })),
          diagnostics: scene?.diagnostics });
      }
      const entry = { theme: name, slides, recommendation, metrics: { ...measured, exportMs, layoutsMs: Number(layoutsMs.toFixed(2)),
        planBytes: Buffer.byteLength(JSON.stringify(saved.plan)), pptxBytes: bytes.length, peakProcessMiB: Math.round(process.resourceUsage().maxRSS / 1024) },
      export: { sha256: status.artifact.sha256, planVersion: status.artifact.planVersion, charts: verification.info.charts } };
      manifest.push(entry);
      return entry;
    }

    const briefs = [
      ['corporate', 'Corporate decision briefing', 'operating-report.txt', 'boardroom'],
      ['financial', 'Quarterly financial review', 'operating-budget.xlsx', 'data-intelligence'],
      ['research', 'Research field survey', 'field-survey.pdf', 'research-folio'],
      ['product', 'Workbench product catalogue', 'specimen-record.docx', 'atelier'],
      ['startup', 'Startup investor pitch', 'startup-pitch.txt', 'venture'],
      ['technical', 'Technical architecture briefing', 'bench-trials.pptx', 'obsidian-systems'],
      ['campaign', 'Campaign creative briefing', 'campaign-brief.txt', 'campaign-signal'],
    ];
    for (const [name, title, source, expected] of briefs) {
      const baseRequest = { title, fileIds: [idOf(source) ?? extras[source]], slideCount: name === 'financial' ? 6 : 4 };
      if (name === 'corporate') {
        const { route, saved } = await makeDeck(baseRequest);
        await capture('corporate-standard', route, saved, { mode: 'standard' });
      }
      const request = { ...baseRequest, design: name === 'research' ? { mode: 'preferred', preferredTheme: expected }
        : { mode: 'automatic', brief: { visualPreference: name === 'product' ? 'imagery' : 'balanced' } } };
      const start = performance.now();
      const { route, saved } = await makeDeck(request);
      const planningMs = Math.round(performance.now() - start);
      assert.equal(saved.plan.slides[0].design?.theme.id, expected, JSON.stringify(saved.designResult));
      if (['corporate', 'financial', 'product', 'research'].includes(name)) {
        await capture(`${name}-${request.design.mode}`, route, saved, saved.designResult, { planningMs });
      } else {
        const { bytes, exportMs, status } = await exportDeck(route, saved);
        manifest.push({ theme: name, workflowOnly: true, recommendation: saved.designResult, planningMs, exportMs,
          export: { sha256: status.artifact.sha256, slides: saved.plan.slides.length, pptxBytes: bytes.length } });
      }
    }

    const { route, deck, file, plan: starter } = await db.createDeck();
    const docxId = idOf('specimen-record.docx');
    await db.Presentation.updateOne({ _id: deck._id }, { $set: { sourceFiles: [file._id, docxId] } });
    const citation = starter.slides[0].sourceReferences[0];
    const fixture = makeStageF({ fileId: String(file._id), citation });
    const chart = fixture['native-chart-atlas'].slides[1];
    chart.title = 'Regional sales';
    chart.chartData = { ...starter.slides[3].chartData, title: 'Regional sales' };
    chart.design.evidence = { period: 'Pilot', units: chart.chartData.series.map(({ name }) => ({ series: name, unit: 'USD' })) };
    chart.design.layout = { id: 'e-boardroom-ledger', version: 1 };
    const workflow = { ...fixture['workflows-and-hierarchy'].slides[0], sourceReferences: [],
      speakerNotes: 'Author-supplied synthetic procedure. The directed steps are not inferred from the source files.' };
    const photo = pinE({ ...workflow, slideNumber: 3, type: 'image', title: 'Workbench lamp from the source record',
      design: { ...workflow.design, slideId: globalThis.crypto.randomUUID(), visualization: undefined },
      sourceReferences: [{ fileId: docxId, refKey: 'docx:p1' }] }, 'reading');
    const rhythm = Array.from({ length: 3 }, (_, index) => pinE({ ...chart, type: 'text', title: `Inspection station ${index + 1}`,
      bodyContent: 'The bench checklist uses a common set of observations.',
      keyPoints: ['Check the lamp housing.', 'Record the console status.', 'Review the inspection notes.'],
      chartData: undefined, sourceReferences: [], speakerNotes: 'Author-supplied synthetic inspection checklist.',
      design: { ...chart.design, slideId: randomUUID(), visualization: undefined, evidence: undefined } }, 'reading'));
    const custom = stageEPlan([chart, workflow, photo, ...rhythm], 'Reviewed evidence designs');
    const initial = (await api('PATCH', route, { planVersion: 0, presentationPlan: custom })).presentation;
    await capture('review-before', route, initial, { mode: 'manual baseline' });
    await page.getByRole('button', { name: 'Design recommendation', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Design recommendation' });
    await dialog.getByRole('button', { name: 'Recommend design', exact: true }).click();
    const proposed = await jobReady(route);
    assert.equal(proposed.status, 'ready', proposed.error);
    assert.ok(proposed.summary.changes.some(({ visual }) => visual === 'bar' || visual === 'column'));
    assert.ok(proposed.summary.changes.some(({ visual }) => visual === 'vertical'));
    assert.ok(proposed.summary.changes.some(({ picture }) => picture));
    assert.ok(proposed.summary.signals.some(({ kind }) => kind === 'repeated-composition'));
    assert.ok(!proposed.summary.remainingSignals.some(({ kind }) => kind === 'repeated-composition'));
    await dialog.getByRole('button', { name: 'Apply recommended design' }).waitFor();
    if (output) await dialog.screenshot({ path: join(output, 'design-review.png') });
    await dialog.getByRole('button', { name: 'Apply recommended design' }).click();
    await dialog.waitFor({ state: 'hidden' });
    const applied = await until(() => getDeck(route), ({ planVersion }) => planVersion === 2);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    const undone = await until(() => getDeck(route), ({ planVersion }) => planVersion === 3);
    assert.deepEqual(undone.plan, initial.plan);
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    const redone = await until(() => getDeck(route), ({ planVersion }) => planVersion === 4);
    assert.deepEqual(redone.plan, applied.plan);
    await capture('review-after', route, redone, proposed.summary);
    const sample = await db.createDeck();
    const fallbackRoute = sample.route;
    const { create } = mock;
    let fallback;
    try {
      mock.create = () => {
        const provider = create();
        return { ...provider, complete(args) {
          if (args.system.includes('presentation-design-')) throw ApiError.serviceUnavailable('Simulated design provider outage.');
          return provider.complete(args);
        } };
      };
      await api('POST', `${fallbackRoute}/design-recommendation`, { planVersion: 0 }, 202);
      fallback = await jobReady(fallbackRoute);
      assert.equal(fallback.status, 'ready', fallback.error);
      assert.equal(fallback.summary.mode, 'deterministic');
      assert.ok(fallback.summary.diagnostics.length);
    } finally { mock.create = create; }
    const acceptedFallback = await api('POST', `${fallbackRoute}/design-recommendation/${fallback.id}/accept`, { planVersion: 0 });
    await capture('provider-fallback', fallbackRoute, acceptedFallback.presentation, fallback.summary);
    if (output) {
      const bench = await db.createDeck();
      await db.Presentation.updateOne({ _id: bench.deck._id }, { $set: { sourceFiles: [file._id, docxId] } });
      const metrics = [];
      let version = 0;
      for (const length of [12, 60]) {
        const plan = stageEPlan(Array.from({ length }, (_, index) => {
          const prior = initial.plan.slides[index % initial.plan.slides.length];
          return { ...prior, design: { ...prior.design, slideId: randomUUID() } };
        }), `Stage H ${length}-slide benchmark`);
        const input = { planVersion: version, presentationPlan: plan };
        version = (await api('PATCH', bench.route, input)).presentation.planVersion;
        const start = performance.now();
        const request = await api('POST', `${bench.route}/design-recommendation`, { planVersion: version }, 202);
        const preview = await jobReady(bench.route);
        const readyMs = Math.round(performance.now() - start);
        assert.equal(preview.status, 'ready', preview.error);
        const applied = (await api('POST', `${bench.route}/design-recommendation/${request.id}/accept`, { planVersion: version })).presentation;
        version = applied.planVersion;
        const { exportMs, bytes } = await exportDeck(bench.route, applied);
        const assetMap = new Map((await api('GET', `${bench.route}/pictures`)).assets.map((asset) => [pictureKey(asset.ref), asset]));
        const samples = [];
        for (let run = 0; run < 6; run++) {
          const started = performance.now();
          for (const entry of applied.plan.slides) resolveDesignSlide(entry, applied.plan, { visualAssets: assetMap });
          if (run) samples.push(performance.now() - started);
        }
        const row = await db.Presentation.collection.findOne({ _id: bench.deck._id }, { projection: { versionHistory: 1 } });
        metrics.push({ slides: length, ...preview.summary.metrics, readyMs, exportMs, pptxBytes: bytes.length,
          medianResolveMs: Number(samples.sort((a, b) => a - b)[2].toFixed(1)),
          requestBytes: Buffer.byteLength(JSON.stringify(input)), planBytes: Buffer.byteLength(JSON.stringify(applied.plan)),
          checkpointBytes: Buffer.byteLength(JSON.stringify(row.versionHistory.at(-1))),
          peakProcessMiB: Math.round(process.resourceUsage().maxRSS / 1024) });
      }
      await writeFile(join(output, 'measurements.json'), `${JSON.stringify(metrics, null, 2)}\n`);
    }
    assert.deepEqual(errors, []);
    if (output) await writeFile(join(output, 'stage-h-all.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  });
