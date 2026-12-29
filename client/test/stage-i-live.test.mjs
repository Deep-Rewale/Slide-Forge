import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { makeFixPlan } from '../../server/test/quality-fix-fixtures.mjs';

const baseURL = process.env.SLIDEFORGE_STAGE_I_PREVIEW_URL;
const password = process.env.SLIDEFORGE_STAGE_I_DEMO_PASSWORD || 'SlideForge-StageI-Review!';
const JSZip = createRequire(new URL('../../server/package.json', import.meta.url))('jszip');
const names = ['sample.pdf', 'sample.docx', 'sample.xlsx', 'sample.csv', 'sample.pptx', 'sample.txt', 'sample.png'];
const sourcePath = (name) => fileURLToPath(new URL(`../../server/test/fixtures/${name}`, import.meta.url));
const formats = {
  'sample.pdf': ['pdf', 'page'], 'sample.docx': ['docx', 'paragraphIndex'],
  'sample.xlsx': ['xlsx', 'cell'], 'sample.csv': ['csv', 'row'],
  'sample.pptx': ['pptx', 'slide'], 'sample.txt': ['txt', 'line'], 'sample.png': ['image', 'textRegion'],
};
const mimeTypes = {
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain', png: 'image/png',
};

test('Stage I production build: source formats, editorial decisions, history and exact editable export',
  { skip: !baseURL, timeout: 135_000 }, async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const email = `stage-i-${Date.now()}@slideforge.test`;
    t.diagnostic(`Local test account: ${email}`);
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const issues = [];
    page.on('pageerror', ({ message }) => issues.push(message));
    page.setDefaultTimeout(12_000);
    const button = (name, target = page) => target.getByRole('button', { name, exact: typeof name === 'string' });
    const api = async (method, path, options, expected = 200) => {
      const response = await context.request.fetch(`/api${path}`, { method, ...options });
      const data = await response.json();
      assert.equal(response.status(), expected, `${method} ${path}: ${JSON.stringify(data.error)}`);
      return data.data;
    };
    const readDeck = async (path) => (await api('GET', path)).presentation;
    const readQuality = async (path) => (await api('GET', `${path}/quality`)).quality;
    const readHistory = async (path) => api('GET', `${path}/versions`);
    async function until(read, accept, label) {
      let value;
      for (let turn = 0; turn < 120; turn += 1) {
        value = await read();
        if (accept(value)) return value;
        if (value.status === 'failed' || value.processingStatus === 'failed') {
          assert.fail(`${label}: ${value.error || value.processingError || value.generation?.error || value.job?.error || 'failed'}`);
        }
        await delay(100);
      }
      assert.fail(`${label} did not settle (status ${value?.status})`);
    }
    const metrics = {};
    async function measure(label, fn) {
      const start = performance.now();
      const value = await fn();
      metrics[label] = Math.round(performance.now() - start);
      return value;
    }
    const saved = () => page.getByText('Saved', { exact: true }).waitFor();
    async function exportFromEditor(path, label, expectedVersion) {
      const file = await measure(label, async () => {
        const event = page.waitForEvent('download');
        await button(/^(Export PowerPoint|Regenerate PowerPoint)$/).click();
        return event;
      });
      const record = await readDeck(path);
      assert.equal(record.generation.artifact.planVersion, expectedVersion);
      assert.equal(record.generation.hasFile, true);
      return JSZip.loadAsync(await readFile(await file.path()));
    }
    const slideXml = (zip, n) => zip.file(`ppt/slides/slide${n}.xml`).async('string');

    await page.goto('/register');
    await page.getByLabel('Name', { exact: true }).fill('Stage I review');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button('Create account').click();
    await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
    await api('POST', '/auth/logout', {});
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await button('Sign in').click();
    await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
    assert.equal((await api('GET', '/auth/me')).user.email, email);
    await button('New project').click();
    await page.getByLabel('Project name', { exact: true }).fill('Regional operations review');
    await page.getByLabel('Description', { exact: true }).fill('Summarize quarterly throughput, operating risks, and regional performance.');
    await button('Create project').click();
    await page.getByRole('link', { name: 'Open Regional operations review' }).click();
    await page.getByRole('heading', { name: 'Regional operations review', exact: true }).waitFor();
    const projectPath = new URL(page.url()).pathname;
    const fixtures = await Promise.all(names.map(async (name) => ({
      name, mimeType: mimeTypes[name.split('.').at(-1)], buffer: await readFile(sourcePath(name)),
    })));
    const files = await measure('upload_and_extract_8_ms', async () => {
      const response = page.waitForResponse((res) => res.url().endsWith('/files/upload') && res.status() === 201);
      await page.locator('input[type=file]').setInputFiles([
        ...fixtures,
        { name: 'field-brief.txt', mimeType: 'text/plain', buffer: Buffer.from(
          'Operations brief — 2026-09-30\nOn-time delivery reached 98.5%.\nNorth reached 120 units.\nThe pilot saved $1.2M.\n' +
          'The review covers distribution readiness, measured throughput, and regional variation.\n' +
          'The next operating review will verify capacity and report any delayed shipments against the revised plan.\n',
        ) },
      ]);
      const uploaded = (await (await response).json()).data.files;
      assert.equal(uploaded.length, 8);
      return Promise.all(uploaded.map(({ id }) => until(
        async () => (await api('GET', `/files/${id}`)).file, ({ processingStatus }) => processingStatus === 'processed', 'Source extraction',
      )));
    });
    const documents = new Map();
    for (const file of files) {
      const { document } = await api('GET', `/files/${file.id}/content`);
      const [format, field] = formats[file.originalName] ?? ['txt', 'line'];
      assert.ok(document.sourceReferences.some((ref) => ref.format === format && Object.hasOwn(ref, field) && ref.label), file.originalName);
      assert.equal(document.fileId, file.id);
      documents.set(file.originalName, document);
    }
    const row = page.getByRole('listitem').filter({ hasText: 'field-brief.txt' });
    await button('Inspect', row).click();
    const inspector = page.getByRole('region', { name: 'Document inspector' });
    await inspector.getByText(/On-time delivery reached 98.5%/).waitFor();
    await button('Sources', inspector).click();
    await inspector.getByText('Line 2', { exact: true }).waitFor();
    await inspector.getByRole('button', { name: 'Close' }).last().click();

    const small = await measure('plan_6_ms', async () => {
      await button('Plan a presentation').click();
      await page.getByRole('checkbox', { name: /field-brief\.txt/ }).check();
      await page.getByLabel(/Presentation title/).fill('Field operating brief');
      await page.getByLabel(/Objective/).fill('Communicate verified operating measures and next steps.');
      await page.getByLabel(/Audience/).fill('Regional managers');
      await page.getByLabel('Approximate slides').fill('6');
      const response = page.waitForResponse((res) => res.url().endsWith('/presentation-plan') && res.status() === 202);
      await button('Plan presentation').click();
      const value = (await (await response).json()).data.presentation;
      return until(() => readDeck(`/presentations/${value.id}`), ({ status }) => status === 'planned', 'Text planning');
    });
    const textPath = `/presentations/${small.id}`;
    const fixture = makeFixPlan();
    const brief = documents.get('field-brief.txt');
    assert.ok(small.plan.slides.some(({ sourceReferences }) => sourceReferences.some(({ fileId }) => fileId === brief.fileId)));
    for (const [index, line] of [1, 3, 2, 4, 6, 6].entries()) {
      assert.ok(brief.sourceReferences.some((reference) => reference.line === line));
      fixture.slides[index].sourceReferences = [{ fileId: brief.fileId, refKey: `txt:l${line}` }];
    }
    Object.assign(fixture, { title: small.plan.title, objective: small.plan.objective, audience: small.plan.audience });
    Object.assign(fixture.slides[0], { title: small.plan.title, subtitle: 'Operating measures and next steps', bodyContent: '' });
    Object.assign(fixture.slides[1], { title: 'Overview', bodyContent: 'North reached 120.', subtitle: '' });
    delete fixture.slides[1].textPlacement;
    Object.assign(fixture.slides[2], { title: 'Operating measures', bodyContent: 'On-time delivery reached 98.5%.',
      speakerNotes: 'Verify original entries dated 2026-09-30; the pilot saved $1.2M.' });
    Object.assign(fixture.slides[3], { type: 'text', title: 'Budget impact', bodyContent: 'The pilot saved $1.2M.' });
    delete fixture.slides[3].chartData;
    Object.assign(fixture.slides[4], { type: 'text', title: 'Distribution risks',
      bodyContent: 'The next operating review will verify capacity and report any delayed shipments against the revised plan.' });
    delete fixture.slides[4].tableData;
    Object.assign(fixture.slides[5], { title: 'Next operating review', bodyContent: 'Verify capacity and check delayed shipments.' });
    await api('PATCH', textPath, { data: { planVersion: small.planVersion, presentationPlan: fixture } });
    await measure('editor_6_ms', async () => {
      await page.getByRole('link', { name: 'Preview & Edit', exact: true }).click();
      await page.getByRole('region', { name: 'Live slide preview' }).waitFor();
    });
    await button('02 Overview').click();
    await page.getByRole('textbox', { name: 'Slide body', exact: true }).fill('North reached 120 units.');
    await saved();
    assert.equal((await readDeck(textPath)).plan.slides[1].bodyContent, 'North reached 120 units.');
    await button(/^Slide title:/, page.getByRole('region', { name: 'Live slide preview' })).click();
    await page.getByRole('combobox', { name: /^Alignment/ }).selectOption('center');
    await saved();
    const aligned = await readDeck(textPath);
    assert.equal(aligned.plan.slides[1].textPlacement.title.align, 'center');
    await button('Undo').click();
    await saved();
    const undoneLayout = await readDeck(textPath);
    assert.equal(undoneLayout.plan.slides[1].textPlacement, undefined);
    await button('Redo').click();
    await saved();
    assert.equal((await readDeck(textPath)).plan.slides[1].textPlacement.title.align, 'center');
    const title = page.getByRole('textbox', { name: 'Presentation title' });
    await title.fill('Field operating brief — reviewed');
    await saved();
    const beforeFix = await readDeck(textPath);
    await exportFromEditor(textPath, 'export_after_edits_6_ms', beforeFix.planVersion);
    await button('Quality').click();
    const report = await measure('quality_job_6_ms', async () => {
      await button('Analyze presentation').click();
      await page.getByRole('heading', { name: 'Quality summary' }).waitFor();
      return readQuality(textPath);
    });
    assert.equal(report.report.presentationVersion, beforeFix.planVersion);
    assert.ok(report.report.findings.some(({ autoFixable }) => autoFixable));
    await button('Preview fix').click();
    const fixDialog = page.getByRole('dialog', { name: 'Preview quality fix' });
    await fixDialog.getByRole('table', { name: /Before and after/ }).waitFor();
    assert.deepEqual((await readDeck(textPath)).plan, beforeFix.plan);
    await button('Apply fix', fixDialog).click();
    await page.getByText('Quality fix applied', { exact: true }).waitFor();
    const fixed = await readDeck(textPath);
    assert.equal(fixed.planVersion, beforeFix.planVersion + 1);
    for (let i = 0; i < fixed.plan.slides.length; i += 1) {
      const { textPlacement: _a, ...oldSlide } = beforeFix.plan.slides[i];
      const { textPlacement: _b, ...newSlide } = fixed.plan.slides[i];
      assert.deepEqual(newSlide, oldSlide);
    }
    await until(() => readQuality(textPath), ({ status }) => status === 'current', 'Reanalysis after fix');
    await exportFromEditor(textPath, 'export_after_fix_6_ms', fixed.planVersion);
    await button('Version history').click();
    const history = page.getByRole('dialog', { name: 'Version history' });
    await history.getByLabel('Checkpoint name').fill('Reviewed layout baseline');
    await button('Save checkpoint', history).click();
    await history.getByText('Checkpoint saved', { exact: true }).waitFor();
    await button('Close', history).click();
    const historyPage = await measure('history_metadata_ms', () => readHistory(textPath));
    metrics.history_metadata_bytes = Buffer.byteLength(JSON.stringify(historyPage));

    await measure('critique_6_ms', async () => {
      await button('Run AI Review').click();
      await page.getByText('AI review current', { exact: true }).waitFor();
    });
    const previewProposal = async () => {
      await button('Preview AI improvement').click();
      await button('Review AI proposal').click();
      const dialog = page.getByRole('dialog', { name: 'Review AI headline improvement' });
      assert.match(await dialog.getByRole('figure', { name: 'Original slide' }).locator('.deck-element-title').innerText(), /^Overview$/);
      assert.match(await dialog.getByRole('figure', { name: 'Proposed slide' }).locator('.deck-element-title').innerText(), /North reached 120 units/);
      assert.deepEqual((await readDeck(textPath)).plan, fixed.plan);
      return dialog;
    };
    const first = await measure('refinement_6_ms', previewProposal);
    await button('Reject refinement', first).click();
    await page.getByText('AI refinement rejected', { exact: true }).waitFor();
    assert.equal((await readDeck(textPath)).planVersion, fixed.planVersion);
    const second = await previewProposal();
    await button('Accept refinement', second).click();
    await page.getByText('AI refinement applied', { exact: true }).waitFor();
    const refined = await readDeck(textPath);
    assert.equal(refined.planVersion, fixed.planVersion + 1);
    assert.deepEqual(refined.plan.slides[1], { ...fixed.plan.slides[1], title: 'Overview — North reached 120 units.' });
    const accepted = await exportFromEditor(textPath, 'export_after_refinement_6_ms', refined.planVersion);
    assert.match(await slideXml(accepted, 2), /Overview — North reached 120 units/);
    await button('Undo').click();
    await saved();
    const undo = await readDeck(textPath);
    const undoZip = await exportFromEditor(textPath, 'export_after_undo_6_ms', undo.planVersion);
    assert.doesNotMatch(await slideXml(undoZip, 2), /Overview — North reached/);
    await button('Redo').click();
    await saved();
    const redo = await readDeck(textPath);
    const redoZip = await exportFromEditor(textPath, 'export_after_redo_6_ms', redo.planVersion);
    assert.match(await slideXml(redoZip, 2), /Overview — North reached 120 units/);

    await button('Version history').click();
    await button(/Reviewed layout baseline/, history).click();
    await history.getByText(/Slide 2 → 2/).waitFor();
    assert.equal((await readDeck(textPath)).planVersion, redo.planVersion);
    const historical = history.getByRole('region', { name: 'Historical slide preview' });
    await historical.getByLabel('Historical slide').selectOption('1');
    assert.equal(await historical.locator('.deck-element-title').innerText(), 'Overview');
    await button('Restore checkpoint', history).click();
    await measure('restore_6_ms', async () => {
      await button('Confirm restore', history).click();
      await page.getByText('Checkpoint restored', { exact: true }).waitFor();
    });
    const restored = await readDeck(textPath);
    assert.deepEqual(restored.plan, fixed.plan);
    assert.equal(restored.planVersion, redo.planVersion + 1);
    assert.equal((await api('GET', `${textPath}/quality/critique`)).critique.status, 'stale');
    await until(() => readQuality(textPath), ({ status }) => status === 'current', 'Reanalysis after restore');
    const finalText = await exportFromEditor(textPath, 'export_after_restore_6_ms', restored.planVersion);
    assert.match(await slideXml(finalText, 3), /98\.5%/);
    assert.match(await slideXml(finalText, 3), /field-brief\.txt.*Line 2/);
    assert.match(await slideXml(finalText, 4), /\$1\.2M/);
    assert.match(await finalText.file('ppt/notesSlides/notesSlide3.xml').async('string'), /2026-09-30/);
    await page.reload();
    await button('Download PPTX').waitFor();

    const data = await measure('plan_24_ms', async () => {
      const { presentation } = await api('POST', `${projectPath}/presentation-plan`, { data: { title: 'Regional metrics and evidence',
        audience: 'Finance and operations', objective: 'Compare quarterly results and preserve source evidence.',
        fileIds: files.map(({ id }) => id), slideCount: 24 } }, 202);
      return until(() => readDeck(`/presentations/${presentation.id}`), ({ status }) => status === 'planned', 'Multiformat planning');
    });
    assert.equal(data.plan.slides.length, 24);
    const variants = new Set(data.plan.slides.flatMap(({ sourceReferences }) => sourceReferences.map(({ format }) => format)));
    assert.deepEqual([...variants].sort(), ['csv', 'docx', 'image', 'pdf', 'pptx', 'txt', 'xlsx']);
    const dataPath = `/presentations/${data.id}`;
    const gridPlan = structuredClone(data.plan);
    const citeFormat = (format) => gridPlan.slides.flatMap(({ sourceReferences }) => sourceReferences).find((ref) => ref.format === format);
    Object.assign(gridPlan.slides[3], { type: 'chart', title: 'Regional trend', sourceReferences: [citeFormat('csv')],
      chartRecommendation: { chartType: 'column', description: 'Quarterly regional totals.' } });
    Object.assign(gridPlan.slides[4], { type: 'table', title: 'Regional table', sourceReferences: [citeFormat('csv')] });
    Object.assign(gridPlan.slides[5], { type: 'image', title: 'Original source image', sourceReferences: [citeFormat('image')] });
    const { presentation: dataEdited } = await api('PATCH', dataPath, { data: { presentationPlan: gridPlan, planVersion: 0, theme: 'dark' } });
    await measure('editor_24_ms', async () => {
      await page.goto(dataPath);
      await page.getByRole('region', { name: 'Live slide preview' }).waitFor();
    });
    await measure('quality_job_24_ms', async () => {
      await api('POST', `${dataPath}/quality/analyze`, { data: {} }, 202);
      const quality = await until(() => readQuality(dataPath), ({ status }) => status === 'current', 'Multiformat quality analysis');
      assert.equal(quality.report.sourceRevisions.length, 8);
      metrics.quality_report_24_bytes = Buffer.byteLength(JSON.stringify(quality.report));
    });
    await measure('critique_24_ms', async () => {
      await api('POST', `${dataPath}/quality/critique`, { data: { planVersion: dataEdited.planVersion } }, 202);
      const state = await until(async () => (await api('GET', `${dataPath}/quality/critique`)).critique,
        ({ status }) => status === 'current', 'Multiformat critique');
      assert.equal(state.report.sourceRevisions.length, 8);
    });
    const dataZip = await exportFromEditor(dataPath, 'export_24_ms', dataEdited.planVersion);
    assert.match(await slideXml(dataZip, 4), /<c:chart /);
    assert.match(await slideXml(dataZip, 5), /<a:tbl>/);
    assert.match(await slideXml(dataZip, 6), /<p:pic>/);
    assert.ok(Object.keys(dataZip.files).some((name) => /^ppt\/embeddings\/.*\.xlsx$/.test(name)));
    assert.equal(Object.keys(dataZip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length, 24);
    const source = files.find(({ originalName }) => originalName === 'sample.csv');
    const oldDocument = documents.get(source.originalName);
    await api('POST', `/files/${source.id}/reprocess`, { data: {} }, 202);
    await until(async () => (await api('GET', `/files/${source.id}`)).file, ({ processingStatus }) => processingStatus === 'processed', 'Source reprocessing');
    const { document: newDocument } = await api('GET', `/files/${source.id}/content`);
    assert.equal(newDocument.documentId, oldDocument.documentId);
    assert.notEqual(newDocument.updatedAt, oldDocument.updatedAt);
    assert.equal((await readQuality(dataPath)).status, 'stale');
    assert.equal((await readDeck(dataPath)).generation.stale, true);
    await api('GET', `${dataPath}/download`, {}, 409);
    await page.reload();
    const sourceUpdated = await exportFromEditor(dataPath, 'export_after_source_24_ms', dataEdited.planVersion);
    assert.match(await slideXml(sourceUpdated, 4), /<c:chart /);
    assert.equal((await readDeck(dataPath)).planVersion, dataEdited.planVersion);
    assert.deepEqual(issues, []);
    t.diagnostic(JSON.stringify({ email, text: `${baseURL}${textPath}`, data: `${baseURL}${dataPath}`, metrics }));
  });
