import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mongoBinary, startStageH, until } from '../../server/test/stage-h-fixture.mjs';
import { makePictureInputs, uploadPictureInputs } from '../../server/test/stage-g-fixture.mjs';
import { makeStageF } from '../../server/test/stage-f-fixture.mjs';
import { pinE, stageEPlan } from '../../server/test/stage-e-fixture.mjs';
import { pictureKey } from '../../server/src/services/presentation/design/ownedPictures.js';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';
import { validateGeneratedPptx } from '../../server/src/services/presentation/pptx/pptxValidation.js';

const sharp = createRequire(new URL('../../server/package.json', import.meta.url))('sharp');
const output = process.env.SLIDEFORGE_STAGE_I_REVIEW && resolve(process.env.SLIDEFORGE_STAGE_I_REVIEW);
const galleryOutput = process.env.SLIDEFORGE_STAGE_I_STANDARD_GALLERY && resolve(process.env.SLIDEFORGE_STAGE_I_STANDARD_GALLERY);
const standardRoles = ['cover', 'text', 'evidence', 'image', 'conclusion'];

test('Production design library, planning, reviewed design changes, history and native export',
  { skip: !mongoBinary, timeout: 190_000 }, async (t) => {
    await stat('dist/index.html');
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    const db = await startStageH(t);
    const frontend = await preview({ preview: { host: '127.0.0.1', port: 0,
      proxy: { '/api': { target: db.origin, changeOrigin: true } } }, logLevel: 'error' });
    t.after(() => frontend.close());
    const baseURL = `http://127.0.0.1:${frontend.httpServer.address().port}`;
    const { default: env } = await import('../../server/src/config/env.js');
    env.cors.origins.push(baseURL);
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL, viewport: { width: 1680, height: 1050 }, reducedMotion: 'reduce' });
    const [cookie, value] = db.cookieFor().split('=');
    await context.addCookies([{ name: cookie, value, url: baseURL }]);
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
    const canvas = page.locator('.deck-zoom-frame .deck-slide');
    const manifest = [];
    const metrics = {};
    if (output) await mkdir(output, { recursive: true });

    async function api(method, route, body, expected = 200) {
      const reply = await db.request(method, route, body);
      assert.equal(reply.status, expected, `${method} ${route}: ${JSON.stringify(reply.error)}`);
      return reply.data ?? reply.bytes;
    }
    const saved = async (route) => (await api('GET', route)).presentation;
    const revision = (route, number) => until(() => saved(route), (record) => record.planVersion === number);
    const ready = (route) => until(() => api('GET', `${route}/design-recommendation?preview=1`),
      (record) => ['ready', 'failed', 'stale'].includes(record.status));
    const projectId = String(db.project._id);
    const inputs = (await makePictureInputs()).filter(([name]) => name === 'specimen-record.docx');
    const [pictureFile] = await uploadPictureInputs(db, inputs);
    const doc = (await api('GET', `/files/${pictureFile}/content`)).document;
    const pictureCitation = { fileId: pictureFile, refKey: 'docx:p1' };
    assert.ok(doc.sourceReferences.some(({ paragraphIndex }) => paragraphIndex === 1));

    async function editor(route) {
      await page.goto(route);
      await canvas.waitFor();
    }

    async function pictureReady() {
      const image = canvas.locator('img').first();
      await image.waitFor();
      await image.evaluate((element) => element.decode());
    }

    async function capture(name, route, record) {
      const start = performance.now();
      await api('POST', `${route}/generate`, { planVersion: record.planVersion }, 202);
      const { artifact, state, error } = await until(async () => (await api('GET', `${route}/status`)).status,
        (status) => ['generated', 'failed'].includes(status.state));
      assert.equal(state, 'generated', error);
      const bytes = await api('GET', `${route}/download?planVersion=${record.planVersion}&jobId=${artifact.jobId}`);
      const exportMs = Math.round(performance.now() - start);
      const validation = await validateGeneratedPptx(bytes, { expectedSlideCount: record.plan.slides.length });
      assert.ok(validation.ok, validation.errors.join('\n'));
      const assets = new Map((await api('GET', `${route}/pictures`)).assets.map((asset) => [pictureKey(asset.ref), asset]));
      if (output) {
        await mkdir(join(output, 'decks'), { recursive: true });
        await mkdir(join(output, 'browser', name), { recursive: true });
        await writeFile(join(output, 'decks', `${name}.pptx`), bytes);
      }
      await editor(route);
      const slides = [];
      for (const [index, slide] of record.plan.slides.entries()) {
        await page.getByLabel('Slide thumbnails').getByRole('button').nth(index).click();
        const scene = resolveDesignSlide(slide, record.plan, { visualAssets: assets });
        const elements = scene?.elements ?? [];
        if (elements.some(({ kind }) => kind === 'image') || slide.type === 'image') await pictureReady();
        assert.equal(await canvas.getAttribute('data-resolved-layout'), scene?.layout.id ?? null);
        if (output) await canvas.screenshot({ path: join(output, 'browser', name, `slide-${String(index + 1).padStart(2, '0')}.png`) });
        const native = elements.flatMap(({ id, kind, asset, box, crop, style, data, chartType }) => {
          const key = { name: `sf:${id}`, kind };
          if (kind === 'chart') return [{ ...key, categories: data.categories, series: data.series, xValues: data.xValues, chartType }];
          if (kind === 'table') return [{ ...key, rows: [data.header, ...data.rows] }];
          if (kind === 'image') return [{ ...key, box, crop, alt: asset.alt, ref: asset.ref }];
          if (style?.geometry === 'connector') return [{ ...key, box, dx: style.dx, dy: style.dy }];
          return [];
        });
        const tokens = slide.design?.customization && elements.filter(({ slot }) => ['title', 'eyebrow'].includes(slot))
          .map(({ id, typography, color }) => ({ name: `sf:${id}`, face: typography.face, color }));
        for (const token of tokens ?? []) {
          const actual = await canvas.locator(`[data-element-id="${token.name.slice(3)}"]`).evaluate((node) => {
            const style = getComputedStyle(node);
            return { face: style.fontFamily, color: style.color };
          });
          assert.ok(actual.face.includes(token.face));
          assert.equal(actual.color, `rgb(${token.color.match(/../g).map((channel) => parseInt(channel, 16)).join(', ')})`);
        }
        slides.push({ title: slide.title, type: slide.type, layout: scene?.layout, native,
          ...(tokens && { tokens }),
          citation: elements.find(({ role }) => role === 'citation')?.text,
          credits: elements.filter(({ role }) => role === 'credit').map(({ id, fit }) => ({ name: `sf:${id}`, text: fit.lines.join(' ') })),
        });
      }
      manifest.push({ theme: name, slides, metrics: { exportMs, pptxBytes: bytes.length }, export: artifact });
    }

    // Render each of the three legacy palettes with the production SlideCanvas.
    // The outputs are optional; gallery WebP files are distributed in public/.
    const standard = await db.createDeck();
    await db.Presentation.updateOne({ _id: standard.deck._id }, { $push: { sourceFiles: pictureFile } });
    const plain = standard.plan.slides;
    const standardPlan = stageEPlan([
      { ...plain[0], title: 'The workbench pilot', subtitle: 'An operating review' },
      { ...plain[1], title: 'Service closer to home', textPlacement: undefined },
      { ...plain[3], title: 'Regional repair counts', bodyContent: '', keyPoints: [] },
      { ...plain[0], type: 'image', title: 'Portable repair lamp', subtitle: 'A figure from the specimen record', sourceReferences: [pictureCitation] },
      { ...plain[1], type: 'conclusion', title: 'Expand the pilot', bodyContent: '', keyPoints: ['Test at two more sites.', 'Review results next quarter.'] },
    ], 'The workbench pilot');
    let standardSaved = (await api('PATCH', standard.route, { planVersion: 0, presentationPlan: standardPlan })).presentation;
    if (galleryOutput) {
      for (const theme of ['professional', 'minimal', 'dark']) {
        if (standardSaved.visualStyle !== theme) {
          standardSaved = (await api('PATCH', standard.route, { planVersion: standardSaved.planVersion, theme })).presentation;
        }
        const directory = join(galleryOutput, theme);
        await mkdir(directory, { recursive: true });
        await editor(standard.route);
        for (const [index, role] of standardRoles.entries()) {
          await page.getByLabel('Slide thumbnails').getByRole('button').nth(index).click();
          if (role === 'image') await pictureReady();
          await sharp(await canvas.screenshot()).resize(560, 315).webp({ quality: 88 }).toFile(join(directory, `${role}.webp`));
        }
      }
      return;
    }

    // A standard theme switch changes the palette through the same review seam.
    await editor(standard.route);
    await button('Design').click();
    await button('Browse and switch theme').click();
    await button('Select Dark').click();
    const review = page.getByRole('dialog', { name: 'Review design change' });
    await review.locator('.deck-composition-pair').waitFor();
    assert.notEqual(await review.locator('.deck-slide').nth(0).getAttribute('style'),
      await review.locator('.deck-slide').nth(1).getAttribute('style'));
    await button('Apply design change', review).click();
    const dark = await revision(standard.route, standardSaved.planVersion + 1);
    assert.equal(dark.visualStyle, 'dark');
    assert.deepEqual(dark.plan, standardSaved.plan);
    await capture('standard-dark', standard.route, dark);

    async function planning() {
      await page.goto(`/projects/${projectId}`);
      await button('Plan a presentation').click();
      await page.getByRole('checkbox', { name: /specimen-record\.docx/ }).check();
      await page.getByLabel('Approximate slides').fill('4');
    }
    async function submitPlan(title) {
      await page.getByLabel(/Presentation title/).fill(title);
      const request = page.waitForResponse((response) => response.url().endsWith('/presentation-plan') && response.status() === 202);
      await button('Plan presentation').click();
      const result = await (await request).json();
      const route = `/presentations/${result.data.presentation.id}`;
      const record = await until(() => saved(route), (value) => value.status !== 'analyzing');
      assert.equal(record.status, 'planned', record.processingError);
      return { route, record };
    }
    await planning();
    const galleryStart = performance.now();
    await button('Browse theme gallery').focus();
    await page.keyboard.press('Enter');
    const gallery = page.getByRole('dialog', { name: 'Theme gallery' });
    await gallery.getByRole('img', { name: 'Boardroom cover slide' }).evaluate((image) => image.decode());
    metrics.galleryFirstPreviewMs = Math.round(performance.now() - galleryStart);
    assert.equal(await gallery.getByRole('listitem').count(), 14);
    const imagePaths = [];
    for (const role of ['Cover', 'Text', 'Evidence', 'Image', 'Conclusion']) {
      await button(role, gallery).click();
      imagePaths.push(...await gallery.locator('img').evaluateAll((images) => images.map((image) => image.src)));
    }
    assert.equal(new Set(imagePaths).size, 70);
    await Promise.all(imagePaths.map(async (path) => {
      const response = await context.request.get(path);
      assert.match(response.headers()['content-type'] ?? '', /image\/webp/, path);
    }));
    await gallery.getByRole('searchbox').fill('no matching words');
    await gallery.getByText('No matching themes').waitFor();
    await button('Clear filters', gallery).click();
    await gallery.getByLabel('Category').selectOption('Finance');
    assert.equal(await gallery.getByRole('listitem').count(), 4);
    await gallery.getByLabel('Category').selectOption('');
    await button('Cover', gallery).click();
    if (output) await gallery.screenshot({ path: join(output, 'theme-gallery.png') });
    await gallery.getByLabel('Compare Boardroom').check();
    await gallery.getByLabel('Compare Research Folio').check();
    await button('Compare themes (2/3)', gallery).click();
    await button('Evidence', gallery).click();
    assert.equal(await gallery.getByRole('listitem').count(), 2);
    if (output) await gallery.screenshot({ path: join(output, 'theme-comparison.png') });
    await page.keyboard.press('Escape');
    assert.equal(await button('Browse theme gallery').evaluate((node) => node === document.activeElement), true);
    if (output) {
      await page.setViewportSize({ width: 390, height: 844 });
      await button('Browse theme gallery').click();
      assert.equal(await gallery.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), true);
      await gallery.screenshot({ path: join(output, 'theme-gallery-mobile.png') });
      await page.keyboard.press('Escape');
      await page.setViewportSize({ width: 1680, height: 1050 });
    }
    await button('Browse theme gallery').click();
    await gallery.getByRole('searchbox').fill('Research Folio');
    await button('Select Research Folio', gallery).click();
    await page.getByLabel('Preferred visual density').selectOption('detailed');
    await page.getByLabel('Composition preference').selectOption('typographic');
    let start = performance.now();
    const preferred = await submitPlan('Research field survey');
    metrics.preferredPlanningMs = Math.round(performance.now() - start);
    assert.equal(preferred.record.designResult.theme, 'research-folio');
    assert.equal(preferred.record.designResult.brief.supplied.density, 'detailed');
    assert.equal(preferred.record.designResult.brief.supplied.visualPreference, 'typographic');
    assert.ok(preferred.record.plan.slides.some(({ design }) => design?.theme.id === 'research-folio'));
    await capture('preferred-research', preferred.route, preferred.record);
    await planning();
    await page.getByLabel('Design mode').selectOption('automatic');
    await page.getByLabel('Composition preference').selectOption('imagery');
    start = performance.now();
    const automatic = await submitPlan('Workbench product catalogue');
    metrics.mockPlanningMs = Math.round(performance.now() - start);
    assert.equal(automatic.record.designResult.mode, 'mock');
    assert.equal(automatic.record.designResult.brief.supplied.visualPreference, 'imagery');
    await capture('automatic-premium', automatic.route, automatic.record);

    // Author a single test presentation with all native evidence types.
    const proof = await db.createDeck();
    await db.Presentation.updateOne({ _id: proof.deck._id }, { $push: { sourceFiles: pictureFile } });
    const fixture = makeStageF({ fileId: String(proof.file._id), citation: proof.plan.slides[0].sourceReferences[0] });
    const chart = fixture['native-chart-atlas'].slides[1];
    chart.title = 'Regional sales';
    chart.chartData = { ...proof.plan.slides[3].chartData, title: 'Regional sales' };
    chart.design.evidence = { period: 'Pilot', units: chart.chartData.series.map(({ name }) => ({ series: name, unit: 'USD' })) };
    const workflow = fixture['workflows-and-hierarchy'].slides[0];
    const asset = (await api('GET', `${proof.route}/pictures`)).assets.find(({ fileName }) => fileName === 'specimen-record.docx');
    const narrative = pinE({ ...proof.plan.slides[1], title: 'About the inspection', subtitle: 'One workbench pilot',
      type: 'text', textPlacement: undefined, sourceReferences: [], bodyContent: 'The inspection starts with the power supply.',
      keyPoints: ['Check the enclosure.', 'Record the observations.', 'Confirm the next step.'],
      design: { slideId: randomUUID(), theme: chart.design.theme } }, 'reading');
    const photo = pinE({ ...narrative, type: 'image', title: 'Workbench specimen', subtitle: '', bodyContent: '', keyPoints: [],
      sourceReferences: [pictureCitation], design: { ...narrative.design, slideId: randomUUID(), pictures: { version: 1,
        placements: [{ ref: asset.ref, slot: 'hero', fit: 'contain', purpose: 'evidence', focal: { x: .55, y: .52 }, alt: 'Workbench lamp' }] } } }, 'figure');
    const table = pinE({ ...narrative, type: 'table', title: 'Inspection counts', bodyContent: '', keyPoints: [],
      sourceReferences: proof.plan.slides[0].sourceReferences, design: { ...narrative.design, slideId: randomUUID() },
      tableData: { header: ['Region', 'Count'], rows: [['North', '3'], ['South', '2']] } }, 'ledger');
    const original = (await api('PATCH', proof.route, { planVersion: 0,
      presentationPlan: stageEPlan([narrative, chart, table, workflow, photo], 'Native evidence design review') })).presentation;
    await capture('native-before', proof.route, original);
    await page.getByLabel('Slide thumbnails').getByRole('button').first().click();
    await button('Design').click();
    const selector = page.getByLabel('Compatible layout');
    await selector.waitFor();
    if (output) await page.screenshot({ path: join(output, 'design-panel.png') });
    await selector.selectOption({ label: 'Article and margin notes' });
    start = performance.now();
    await button('Preview layout').click();
    await review.locator('.deck-composition-pair').waitFor();
    metrics.layoutPreviewMs = Math.round(performance.now() - start);
    assert.equal((await saved(proof.route)).generation.hasFile, true);
    await button('Reject design change', review).click();
    await button('Close', review).click();
    assert.deepEqual((await saved(proof.route)).plan, original.plan);

    await page.getByLabel('Typography').selectOption('portable');
    await page.getByLabel('Accent color').selectOption('neutral');
    await page.getByLabel('Layout density').selectOption('compact');
    start = performance.now();
    await button('Preview variations').click();
    await review.locator('.deck-composition-pair').waitFor();
    metrics.variationPreviewMs = Math.round(performance.now() - start);
    if (output) await review.screenshot({ path: join(output, 'design-preview.png') });
    await button('Apply design change', review).click();
    const customized = await revision(proof.route, 2);
    assert.equal(customized.generation.stale, true);
    assert.equal(customized.plan.slides[0].design.fontProfile, 'portable');
    assert.deepEqual(customized.plan.slides[0].design.customization, { version: 1, accent: 'neutral', density: 'compact' });
    await button('Undo').click();
    assert.deepEqual((await revision(proof.route, 3)).plan, original.plan);
    await button('Redo').click();
    assert.deepEqual((await revision(proof.route, 4)).plan, customized.plan);
    await selector.selectOption({ label: 'Article and margin notes' });
    await button('Preview layout').click();
    await review.locator('.deck-composition-pair').waitFor();
    await button('Apply design change', review).click();
    const relaid = await revision(proof.route, 5);
    assert.equal(relaid.plan.slides[0].design.layout.id, 'e-boardroom-article');
    assert.deepEqual(relaid.plan.slides.slice(1), original.plan.slides.slice(1));
    await button('Browse and switch theme').click();
    await gallery.getByRole('searchbox').fill('Swiss Grid');
    start = performance.now();
    await button('Select Swiss Grid', gallery).click();
    const proposed = await ready(proof.route);
    assert.equal(proposed.status, 'ready', proposed.error);
    await review.locator('.deck-composition-pair').waitFor();
    metrics.themePreviewMs = Math.round(performance.now() - start);
    await button('Apply design change', review).click();
    const switched = await revision(proof.route, 6);
    assert.ok(switched.plan.slides.every(({ design }) => design.theme.id === 'swiss-grid'));
    const invariant = (plan) => plan.slides.map(({ design, ...slide }) => {
      const { theme, layout, fontProfile, customization, ...material } = design;
      return { ...slide, material };
    });
    assert.deepEqual(invariant(switched.plan), invariant(original.plan));
    await capture('native-customized', proof.route, switched);
    await button('Design').click();
    await button('Crop and focal point').click();
    const pictures = page.getByRole('dialog', { name: 'Source pictures' });
    const focus = pictures.getByLabel('Horizontal focus');
    assert.equal(await focus.inputValue(), '0.55');
    await focus.fill('0.70');
    await pictures.getByLabel('Picture use').selectOption('illustrative');
    await pictures.getByLabel('Picture fit').selectOption('cover');
    await pictures.getByText('Manual crop and protected region').click();
    await button('Specify crop window', pictures).click();
    await button('Cancel', pictures).click();
    assert.deepEqual((await saved(proof.route)).plan, switched.plan);
    const history = (await api('GET', `${proof.route}/versions`)).versions;
    const checkpoint = history.find(({ reason, planVersion }) => reason === 'before-design' && planVersion === 1);
    assert.ok(checkpoint, JSON.stringify(history));
    await button('Version history').click();
    const versions = page.getByRole('dialog', { name: 'Version history' });
    await versions.getByRole('button', { name: /Before design change.*Revision 1\b/i }).click();
    await button('Restore checkpoint', versions).click();
    await button('Confirm restore', versions).click();
    const restored = await revision(proof.route, 7);
    assert.deepEqual(restored.plan, original.plan);
    assert.equal((await saved(proof.route)).planVersion, 7);
    const large = await db.createDeck();
    const baseline = (await api('PATCH', large.route, { planVersion: 0, presentationPlan: stageEPlan(
      Array.from({ length: 60 }, () => ({ ...narrative, design: { ...narrative.design, slideId: randomUUID() } })),
      'Large design switch',
    ) })).presentation;
    const operation = { planVersion: baseline.planVersion, manual: { kind: 'theme', theme: 'swiss-grid' } };
    start = performance.now();
    const largeRequest = await api('POST', `${large.route}/design-recommendation`, operation, 202);
    const largePreview = await ready(large.route);
    assert.equal(largePreview.status, 'ready', largePreview.error);
    assert.equal(largePreview.summary.changes.length, 60);
    const previewMs = Math.round(performance.now() - start);
    start = performance.now();
    await api('POST', `${large.route}/design-recommendation/${largeRequest.id}/accept`, { planVersion: baseline.planVersion });
    const acceptedMs = Math.round(performance.now() - start);
    const snapshots = (await api('GET', `${large.route}/versions`)).versions;
    const largeCheckpoint = (await api('GET', `${large.route}/versions/${snapshots[0].id}`)).version;
    metrics.deck60 = {
      previewMs, acceptedMs, planBytes: Buffer.byteLength(JSON.stringify(largePreview.preview)),
      requestBytes: Buffer.byteLength(JSON.stringify(operation)), checkpointPlanBytes: Buffer.byteLength(JSON.stringify(largeCheckpoint.plan)),
    };
    assert.equal(errors.length, 0, errors.join('\n'));
    metrics.peakNodeMiB = Math.round(process.resourceUsage().maxRSS / 1024);
    if (output) {
      await writeFile(join(output, 'measurements.json'), JSON.stringify(metrics, null, 2));
      await writeFile(join(output, 'stage-i-all.json'), JSON.stringify(manifest, null, 2));
    }
  });
