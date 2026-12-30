import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mongoBinary, startStageH, until } from '../../server/test/stage-h-fixture.mjs';
import { releaseBriefs } from '../../server/test/stage-j-briefs.mjs';
import { stageEPlan } from '../../server/test/stage-e-fixture.mjs';
import { refinementPlan } from '../../server/test/stage-d-refinement-fixture.mjs';
import { ADVANCED_POLICY } from '../../server/src/services/presentation/design/designRegistry.js';
import { advancedLayouts, signatureLayouts } from '../../server/src/services/presentation/design/advanced/catalog.js';
import { themePin } from '../../server/src/services/presentation/designIntelligence/contract.js';
import { cleanComposition } from '../../server/src/services/presentation/designIntelligence/candidates.js';
import { pictureKey } from '../../server/src/services/presentation/design/ownedPictures.js';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';
import { visualFrame } from '../../server/src/services/presentation/design/visualization/catalog.js';
import { refKey } from '../../server/src/services/ai/citations.js';
import { checkSlideObjectIds } from '../../server/src/services/presentation/pptx/pptxObjectIds.js';
import { validateGeneratedPptx } from '../../server/src/services/presentation/pptx/pptxValidation.js';

const require = createRequire(new URL('../../server/package.json', import.meta.url));
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { XMLParser } = require('fast-xml-parser');
const { Document, ImageRun, Packer, Paragraph } = require('docx');
const destination = process.env.SLIDEFORGE_STAGE_J_REVIEW;
const output = destination && resolve(destination);
const synthetic = 'Fictional review data; this is not a real organization or measured population.';
const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false });
const artPath = (id) => new URL(`../../server/src/services/presentation/design/assets/editions/${id}.png`, import.meta.url);
const pick = ({ id, version }) => ({ id, version });
const asList = (value) => value ? [value].flat() : [];
const round = (start) => Math.round(performance.now() - start);

function uploads(brief) {
  const { title, subtitle, premise, steps, measure, unit, labels, values, comparison, reading, close, ask } = brief;
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Readout');
  const header = ['Period', ...(brief.seriesLabels ?? [measure]).map((name) => `${name} (${unit})`)];
  sheet.addRows([header, ...labels.map((label, i) => [label, values[i], ...(comparison ? [comparison[i]] : [])])]);
  const text = [title, subtitle, premise, ...steps, reading, `${close}. ${ask}`, synthetic].join('\n');
  return Promise.all([
    ['brief.txt', 'text/plain', Buffer.from(text)],
    book.xlsx.writeBuffer().then((bytes) => ['readout.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', Buffer.from(bytes)]),
    readFile(artPath(brief.plate[0])).then(async (data) => {
      const doc = new Document({ sections: [{ children: [
        new Paragraph(brief.plate[1]),
        new Paragraph({ children: [new ImageRun({ type: 'png', data, transformation: { width: 450, height: 300 },
          altText: { name: 'Exhibit', title: brief.plate[1], description: 'Original SlideForge illustration.' } })] }),
      ] }] });
      return ['exhibit.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', await Packer.toBuffer(doc)];
    }),
  ]);
}

function releasePlan(brief, { text, grid, image, picture }, assets) {
  const { theme, title, subtitle, headline, premise, steps, measure, unit, detail, reading, plate, close, ask } = brief;
  const premium = !['professional', 'minimal', 'dark'].includes(theme);
  const pinned = premium && themePin(theme);
  const reference = (doc, match) => {
    const source = doc.sourceReferences.find(match);
    assert.ok(source, `No parsed ref: ${doc.fileName}`);
    return { fileId: doc.fileId, refKey: refKey(source) };
  };
  const prose = (line) => reference(text, (entry) => entry.line === line);
  const dataRef = reference(grid, ({ cell }) => cell === 'A2');
  const imageRef = reference(image, ({ paragraphIndex }) => paragraphIndex === 1);
  const { rows } = grid.sheets[0];
  const source = { fileId: grid.fileId, fileName: grid.fileName, grid: 'Readout', kind: 'sheet' };
  const series = rows[0].slice(1).map((name, column) => ({
    name, values: rows.slice(1).map((row) => Number(row[column + 1])),
  }));
  const chartData = { title: measure, categories: rows.slice(1).map(([label]) => label), series, source };
  const tableData = { source, header: rows[0].map(String), rows: rows.slice(1).map((row) => row.map(String)) };
  const ordered = !['studio-pop', 'cinematic', 'atelier', 'campaign-signal'].includes(theme);
  const form = series.length > 1 ? 'grouped-column' : ordered ? 'line' : 'bar';
  const chartDesign = { evidence: { period: brief.period ?? `${brief.labels[0]}–${brief.labels.at(-1)}`,
    ...(ordered && { order: 'time' }), units: series.map(({ name }) => ({ series: name, unit })) },
    visualization: { version: 1, kind: 'chart', form } };
  const picturePin = (fit = 'contain') => ({ pictures: { version: 1, placements: [{
    ref: picture.ref, slot: 'hero', fit, purpose: fit === 'cover' ? 'illustrative' : 'evidence',
    alt: plate[1], focal: { x: .56, y: .50 },
  }] } });
  const art = { id: plate[0], version: 1, focal: { x: .58, y: .51 } };
  const build = (type, title, options = {}, favored = '', envelope = {}) => {
    const entry = { type, title, subtitle: '', bodyContent: '', keyPoints: [], sourceReferences: [],
      speakerNotes: `${synthetic} ${options.note ?? ''}`.trim(), ...options };
    delete entry.note;
    if (!premium) return entry;
    const layout = favored === 'signature' ? signatureLayouts(pinned, type)[0]
      : favored === 'visual' ? visualFrame(pinned, 2)
        : advancedLayouts(pinned, type).find(({ advanced }) => advanced.family === favored);
    assert.ok(layout, `${theme} ${type}: ${favored}`);
    return { ...entry, design: { slideId: randomUUID(), policy: ADVANCED_POLICY, theme: pinned, layout: pick(layout), ...envelope } };
  };
  const cover = build('title', title, { subtitle },
    brief.artHeavy ? (theme === 'cinematic' ? 'reveal' : 'portrait') : 'signature', brief.artHeavy ? { asset: art } : {});
  const intro = build('text', headline, { bodyContent: premise, keyPoints: steps, sourceReferences: [prose(3)] },
    ['venture', 'studio-pop'].includes(theme) ? 'columns' : ['cinematic', 'atelier'].includes(theme) ? 'reading' : 'article');
  const process = build('process', theme === 'obsidian-systems' ? 'Acknowledge only after the result' : 'How the work moves',
    { sourceReferences: [prose(4)], ...(!premium && { keyPoints: steps }) }, 'visual', { visualization: {
      version: 1, kind: 'diagram', family: 'horizontal',
      nodes: steps.map((label, n) => ({ id: `step-${n}`, label: label.replace(/\.$/, ''), role: ['input', 'stage', 'output'][n] })),
      edges: [0, 1].map((n) => ({ id: `edge-${n}`, from: `step-${n}`, to: `step-${n + 1}` })),
    } });
  const plot = build('chart', detail, { subtitle: reading, sourceReferences: [dataRef], chartData,
    chartRecommendation: { chartType: form === 'line' ? 'line' : 'bar', description: reading }, note: `Source units: ${unit}.` },
  'signature', chartDesign);
  const ledger = build('table', 'The source record', { subtitle: reading, sourceReferences: [dataRef], tableData }, 'ledger');
  const exhibit = build('image', plate[1], { subtitle: 'Original illustration', sourceReferences: [imageRef] },
    'figure', premium ? picturePin() : {});
  const conclusion = build('conclusion', close, { subtitle: ask.length < 83 ? ask : '', bodyContent: ask.length >= 83 ? ask : '',
    keyPoints: brief.artHeavy ? [] : steps.slice(-1), sourceReferences: [prose(8)] }, 'signature');
  const proof = brief.target && build('metric', 'The proposed seed raise', { subtitle: 'Budget target; not an observed result.',
    sourceReferences: [prose(8)] }, 'measure', { metric: { value: brief.target, unit: 'USD', label: 'Proposed seed raise', basis: 'target' } });
  const secondImage = brief.artHeavy && build('image', theme === 'atelier' ? 'Surface and silhouette' : 'The silhouette in studio light',
    { subtitle: 'An alternate view of the source illustration', sourceReferences: [imageRef] }, 'portrait', { asset: { ...art, focal: { x: .49, y: .56 } } });
  const sequence = brief.artHeavy ? [cover, exhibit, intro, secondImage, plot, conclusion]
    : ['professional', 'minimal', 'dark'].includes(theme) ? [cover, intro, process, plot, ledger, exhibit, conclusion]
      : brief.dataHeavy ? [cover, intro, plot, ledger, process, exhibit, conclusion]
        : [cover, intro, exhibit, plot, process, proof, conclusion];
  const plan = stageEPlan(sequence.filter(Boolean), title);
  if (premium) for (const entry of plan.slides) {
    const scene = cleanComposition(entry, plan, assets);
    const errors = resolveDesignSlide(entry, plan, { visualAssets: assets }).diagnostics;
    assert.ok(scene, `${theme} ${entry.title}: ${JSON.stringify(errors)}`);
  }
  return plan;
}

test('Stage J production browser: registered user, real sources, complete review decks and large-deck measurements',
  { skip: !mongoBinary, timeout: 330_000 }, async (t) => {
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    const db = await startStageH(t);
    const site = await preview({ preview: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: db.origin, changeOrigin: true } } }, logLevel: 'error' });
    t.after(() => site.close());
    const baseURL = `http://127.0.0.1:${site.httpServer.address().port}`;
    const { default: env } = await import('../../server/src/config/env.js');
    env.cors.origins.push(baseURL);
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL, viewport: { width: 1820, height: 1100 },
      deviceScaleFactor: 1.8, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(14_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const button = (name, root = page) => root.getByRole('button', { name, exact: true });
    const canvas = page.locator('.deck-zoom-frame .deck-slide');
    const thumbs = page.getByLabel('Slide thumbnails').getByRole('button');
    const manifest = [], metrics = {};
    if (output) await mkdir(join(output, 'decks'), { recursive: true });

    async function api(method, route, data, expected = 200) {
      const response = await context.request.fetch(`/api${route}`, { method, data });
      const bytes = response.headers()['content-type']?.includes('json') ? await response.json() : await response.body();
      assert.equal(response.status(), expected, `${method} ${route}: ${JSON.stringify(bytes.error)}`);
      return bytes.data ?? bytes;
    }
    const saved = async (route) => (await api('GET', route)).presentation;
    const settled = (route) => until(() => saved(route), ({ status }) => status !== 'analyzing');

    async function fillUpload(project, files, ui) {
      if (ui) {
        await page.getByRole('button', { name: 'Upload files', exact: true }).waitFor();
        const responses = [];
        const collect = (response) => {
          if (response.request().method() === 'POST' && response.url().endsWith('/files/upload')) responses.push(response);
        };
        page.on('response', collect);
        try {
          await page.locator('input[type=file]').setInputFiles(files.map(([name, mimeType, buffer]) => ({ name, mimeType, buffer })));
          await button('Start upload').click();
          const queue = page.getByRole('list', { name: 'Selected files' });
          for (const [name] of files) {
            await queue.getByRole('listitem').filter({ hasText: name }).getByText('Uploaded', { exact: true }).waitFor();
          }
          assert.equal(responses.length, files.length);
          return (await Promise.all(responses.map(async (uploaded) => {
            const result = await uploaded.json();
            assert.equal(uploaded.status(), 201, JSON.stringify(result.error));
            return result.data.files;
          }))).flat();
        } finally {
          page.off('response', collect);
        }
      }
      const request = new FormData();
      for (const [name, type, bytes] of files) request.append('files', new Blob([bytes], { type }), name);
      const response = await context.request.post(`/api/projects/${project}/files/upload`, { multipart: request });
      assert.equal(response.status(), 201, await response.text());
      return (await response.json()).data.files;
    }

    async function render(route, record) {
      const start = performance.now();
      await api('POST', `${route}/generate`, { planVersion: record.planVersion }, 202);
      const state = await until(async () => (await api('GET', `${route}/status`)).status, ({ state }) => ['generated', 'failed'].includes(state));
      assert.equal(state.state, 'generated', state.error);
      const { artifact } = state;
      const bytes = await api('GET', `${route}/download?planVersion=${record.planVersion}&jobId=${artifact.jobId}`);
      const validation = await validateGeneratedPptx(bytes, { expectedSlideCount: record.plan.slides.length });
      assert.ok(validation.ok, validation.errors.join('\n'));
      return { artifact, bytes, exportMs: round(start) };
    }

    async function capture(name, route, record, assets, planning) {
      const { bytes, artifact, exportMs } = await render(route, record);
      const zip = await JSZip.loadAsync(bytes);
      const slides = [];
      if (output) {
        await mkdir(join(output, 'browser', name), { recursive: true });
        await writeFile(join(output, 'decks', `${name}.pptx`), bytes);
      }
      await page.goto(route);
      await canvas.waitFor();
      for (const [index, slide] of record.plan.slides.entries()) {
        const xml = await zip.file(`ppt/slides/slide${index + 1}.xml`).async('string');
        const notes = await zip.file(`ppt/notesSlides/notesSlide${index + 1}.xml`).async('string');
        assert.deepEqual(checkSlideObjectIds(xml), [], `${name} slide ${index + 1}`);
        if (slide.speakerNotes.includes(synthetic)) assert.ok(notes.includes(synthetic), `${name} slide ${index + 1} lost notes`);
        await thumbs.nth(index).click();
        const scene = resolveDesignSlide(slide, record.plan, { visualAssets: assets });
        const elements = scene?.elements ?? [];
        assert.equal(await canvas.getAttribute('data-resolved-layout'), scene?.layout.id ?? null);
        if (slide.type === 'image' || elements.some(({ kind }) => kind === 'image')) {
          await canvas.locator('img').first().waitFor();
          for (const image of await canvas.locator('img').all()) await image.evaluate((node) => node.decode());
        }
        const native = elements.flatMap(({ id, kind, asset, box, crop, style, data, chartType }) => {
          const entry = { name: `sf:${id}`, kind };
          if (kind === 'chart') return [{ ...entry, categories: data.categories, series: data.series, chartType }];
          if (kind === 'table') return [{ ...entry, rows: [data.header, ...data.rows] }];
          if (kind === 'image') return [{ ...entry, box, crop, alt: asset.alt, ref: asset.ref }];
          if (style?.geometry === 'connector') return [{ ...entry, box, dx: style.dx, dy: style.dy }];
          return [];
        });
        if (!scene) {
          const tree = parser.parse(xml)['p:sld']['p:cSld']['p:spTree'];
          const frames = asList(tree['p:graphicFrame']);
          if (slide.chartData) {
            const chart = frames.find((entry) => entry['a:graphic']['a:graphicData']['c:chart']);
            assert.ok(chart, `${name} chart must be native`);
            native.push({ name: chart['p:nvGraphicFramePr']['p:cNvPr']['@_name'], kind: 'chart',
              categories: slide.chartData.categories, series: slide.chartData.series, chartType: 'legacy' });
          }
          if (slide.tableData) {
            const table = frames.find((entry) => entry['a:graphic']['a:graphicData']['a:tbl']);
            assert.ok(table, `${name} table must be native`);
            native.push({ name: table['p:nvGraphicFramePr']['p:cNvPr']['@_name'], kind: 'table',
              rows: [slide.tableData.header, ...slide.tableData.rows] });
          }
          if (slide.type === 'image') {
            const picture = asList(tree['p:pic'])[0]?.['p:nvPicPr']['p:cNvPr'];
            assert.ok(picture, `${name} picture must be native`);
            native.push({ name: picture['@_name'], kind: 'image', legacy: true });
          }
        }
        const capture = `slide-${String(index + 1).padStart(2, '0')}.png`;
        if (output) await canvas.screenshot({ path: join(output, 'browser', name, capture) });
        slides.push({ title: slide.title, type: slide.type, theme: slide.design?.theme, layout: scene?.layout, native,
          citation: elements.find(({ role }) => role === 'citation')?.text,
          credits: elements.filter(({ role }) => role === 'credit').map(({ id, fit }) => ({ name: `sf:${id}`, text: fit.lines.join(' ') })),
          diagnostics: scene?.diagnostics });
      }
      manifest.push({ theme: name, slides, planning, export: artifact, metrics: { exportMs, bytes: bytes.length } });
    }

    await page.goto('/register');
    await page.getByLabel('Name', { exact: true }).fill('SlideForge release reviewer');
    await page.getByLabel('Email', { exact: true }).fill(`stage-j-${randomUUID()}@example.test`);
    await page.getByLabel('Password', { exact: true }).fill('Review-Phase8-J-local!');
    await button('Create account').click();
    await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
    let large;
    for (const [index, brief] of releaseBriefs.entries()) {
      const project = (await api('POST', '/projects', { name: brief.title }, 201)).project._id;
      if (!index) await page.goto(`/projects/${project}`);
      const files = await fillUpload(project, await uploads(brief), !index);
      await Promise.all(files.map(({ id }) => until(async () => (await api('GET', `/files/${id}`)).file,
        ({ processingStatus }) => processingStatus === 'processed')));
      const documents = Object.fromEntries(await Promise.all(files.map(async ({ id, originalName }) =>
        [originalName, (await api('GET', `/files/${id}/content`)).document])));
      const premium = index < 11;
      const auto = ['obsidian-systems', 'cinematic'].includes(brief.theme);
      const design = premium ? { mode: auto ? 'automatic' : 'preferred',
        ...(!auto && { preferredTheme: brief.theme }), brief: { visualPreference: brief.artHeavy ? 'imagery' : 'balanced' } }
        : { mode: 'standard', standardTheme: brief.theme };
      const start = performance.now();
      let created;
      if (!index) {
        await button('Plan a presentation').click();
        for (const { originalName } of files) await page.getByRole('checkbox', { name: new RegExp(originalName) }).check();
        await page.getByLabel(/Presentation title/).fill(brief.title);
        await page.getByLabel('Approximate slides').fill('7');
        await button('Browse theme gallery').click();
        const gallery = page.getByRole('dialog', { name: 'Theme gallery' });
        await gallery.getByRole('img', { name: 'Boardroom cover slide' }).evaluate((node) => node.decode());
        if (output) await gallery.screenshot({ path: join(output, 'theme-gallery.png') });
        await button('Select Boardroom', gallery).click();
        const response = page.waitForResponse((entry) => entry.url().endsWith('/presentation-plan') && entry.status() === 202);
        await button('Plan presentation').click();
        created = (await (await response).json()).data.presentation;
      } else {
        const title = brief.theme === 'obsidian-systems' ? 'Technical architecture: The replay boundary'
          : brief.theme === 'cinematic' ? 'Product launch: Meet Halo' : brief.title;
        created = (await api('POST', `/projects/${project}/presentation-plan`, { fileIds: files.map(({ id }) => id),
          title, objective: brief.headline, audience: brief.subtitle, slideCount: 7, design }, 202)).presentation;
      }
      const route = `/presentations/${created.id}`;
      const initial = await settled(route);
      assert.equal(initial.status, 'planned', initial.processingError);
      const planning = { ms: round(start), mode: initial.designResult?.mode ?? 'standard', authoredFinish: true };
      if (premium) assert.equal(initial.plan.slides[0].design?.theme.id, brief.theme);
      else assert.equal(initial.visualStyle, brief.theme);
      const catalog = (await api('GET', `${route}/pictures`)).assets;
      const picture = catalog.find(({ fileName }) => fileName === 'exhibit.docx');
      assert.ok(picture?.available);
      const assets = new Map(catalog.map((asset) => [pictureKey(asset.ref), asset]));
      if (brief.theme === 'obsidian-systems') await capture('automatic-draft', route, initial, assets, { ...planning, authoredFinish: false });
      const authored = releasePlan(brief, { text: documents['brief.txt'], grid: documents['readout.xlsx'],
        image: documents['exhibit.docx'], picture }, assets);
      const current = (await api('PATCH', route, { planVersion: initial.planVersion, presentationPlan: authored })).presentation;
      assert.equal(current.plan.slides.length, authored.slides.length);
      await capture(brief.theme, route, current, assets, planning);
      if (!index) {
        const exportHeading = page.getByRole('heading', { name: 'Your presentation is ready.' });
        await page.goto(`${route}?view=export`);
        await exportHeading.waitFor();
        await button('Next slide').click();
        const selection = page.getByText(`Slide 2 of ${authored.slides.length}`, { exact: true });
        await selection.waitFor();
        await page.getByRole('link', { name: 'Return to project' }).click();
        await page.locator('.source-heading').waitFor();

        const refreshPath = `**/api${route}`;
        const recheck = Promise.withResolvers();
        await page.route(refreshPath, async (request) => {
          await recheck.promise;
          await request.continue();
        }, { times: 1 });
        try {
          await page.goBack();
          await exportHeading.waitFor();
          await selection.waitFor();
          assert.equal(await page.locator('.sf-pending-content').count(), 0);
          assert(await button('Download PowerPoint').isDisabled());
        } finally {
          recheck.resolve();
        }
        await page.locator('.sf-download-button:enabled').waitFor();
      }
      if (!index && output) {
        await page.getByRole('link', { name: 'Preview & Edit' }).click();
        await canvas.waitFor();
        await thumbs.first().click();
        await button('Design').click();
        await page.getByLabel('Compatible layout').waitFor();
        await page.screenshot({ path: join(output, 'editor.png'), scale: 'css' });
      }
      if (brief.theme === 'data-intelligence') large = { route, current };
    }

    // Same-content control for comparing the studies, D.1, E and Stage J.
    const control = releaseBriefs[0];
    const controlProject = (await api('POST', '/projects', { name: 'Same brief · eleven theme bookends' }, 201)).project._id;
    const [file] = await fillUpload(controlProject, [['control.txt', 'text/plain',
      Buffer.from('Making room for repair\nExpand the pilot\nTest two more sites.\nReview next quarter.')]], false);
    await until(async () => (await api('GET', `/files/${file.id}`)).file, ({ processingStatus }) => processingStatus === 'processed');
    const controlInitial = (await api('POST', `/projects/${controlProject}/presentation-plan`, { fileIds: [file.id], slideCount: 4, title: control.title }, 202)).presentation;
    const controlRoute = `/presentations/${controlInitial.id}`;
    await settled(controlRoute);
    const controls = releaseBriefs.slice(0, 11).flatMap(({ theme }) => {
      const material = refinementPlan(theme).slides;
      return [material[0], material[13]].map((slide) => ({
        ...slide, sourceReferences: [], speakerNotes: synthetic,
        design: { slideId: randomUUID(), policy: ADVANCED_POLICY, theme: themePin(theme),
          layout: pick(signatureLayouts(themePin(theme), slide.type)[0]) },
      }));
    });
    const comparison = (await api('PATCH', controlRoute, { planVersion: 0,
      presentationPlan: stageEPlan(controls, 'Same brief across eleven premium themes') })).presentation;
    await capture('same-content-bookends', controlRoute, comparison, new Map(), null);

    // Test the largest supported editor length with real charts/tables and a reusable source image.
    const mixed = stageEPlan(Array.from({ length: 60 }, (_, index) => {
      const slide = large.current.plan.slides[index % large.current.plan.slides.length];
      return { ...slide, design: { ...slide.design, slideId: randomUUID() } };
    }), '60-slide mixed evidence replay');
    const payload = { planVersion: large.current.planVersion, presentationPlan: mixed };
    const current = (await api('PATCH', large.route, payload)).presentation;
    let start = performance.now();
    await page.goto(large.route);
    await canvas.waitFor();
    const editorReadyMs = round(start);
    start = performance.now();
    await thumbs.nth(59).click();
    await canvas.getByText(mixed.slides[59].title, { exact: true }).waitFor();
    const jumpToSlide60Ms = round(start);
    const stress = await render(large.route, current);
    // Switch an all-text 60-slide variant separately; asset crop must not be reinterpreted
    // to make an arbitrary cross-theme image frame pass.
    const narrative = current.plan.slides.find(({ type }) => type === 'text');
    const textDeck = stageEPlan(mixed.slides.map((_, index) => ({ ...narrative, title: `${narrative.title} ${index + 1}`,
      design: { ...narrative.design, slideId: randomUUID() } })), '60-slide theme switch');
    const before = (await api('PATCH', large.route, { planVersion: current.planVersion, presentationPlan: textDeck })).presentation;
    start = performance.now();
    const job = await api('POST', `${large.route}/design-recommendation`,
      { planVersion: before.planVersion, manual: { kind: 'theme', theme: 'swiss-grid' } }, 202);
    const review = await until(() => api('GET', `${large.route}/design-recommendation?preview=1`),
      ({ status }) => ['ready', 'failed'].includes(status));
    const switchPreviewMs = round(start);
    assert.equal(review.status, 'ready', review.error);
    assert.equal(review.summary.changes.length, 60);
    start = performance.now();
    await api('POST', `${large.route}/design-recommendation/${job.id}/accept`, { planVersion: before.planVersion });
    metrics.mixed60 = { editorReadyMs, jumpToSlide60Ms, exportMs: stress.exportMs, pptxBytes: stress.bytes.length,
      requestBytes: Buffer.byteLength(JSON.stringify(payload)), switchPreviewMs, switchAcceptMs: round(start),
      nodePeakMiB: Math.round(process.resourceUsage().maxRSS / 1024) };
    assert.deepEqual(errors, []);
    if (output) {
      await writeFile(join(output, 'stage-j-all.json'), JSON.stringify(manifest, null, 2));
      await writeFile(join(output, 'measurements.json'), JSON.stringify(metrics, null, 2));
    }
  });
