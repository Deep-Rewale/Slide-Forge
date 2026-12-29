import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';

const baseURL = process.env.SLIDEFORGE_STAGE_H_PREVIEW_URL;
const requireServer = createRequire(new URL('../../server/package.json', import.meta.url));
const freshEmail = () => `stage-h-${Date.now()}@slideforge.test`;
const password = process.env.SLIDEFORGE_STAGE_H_DEMO_PASSWORD || 'SlideForge-StageH-Review!';

test('production-build preview: upload, plan, refine, compare, restore, reanalyze and download native PowerPoint',
  { skip: !baseURL, timeout: 90_000 }, async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ baseURL, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.setDefaultTimeout(15_000);
    const email = process.env.SLIDEFORGE_STAGE_H_DEMO_EMAIL || freshEmail();
    const api = async (method, path, options, expected = 200) => {
      const response = await context.request.fetch(`/api${path}`, { method, ...options });
      const json = await response.json();
      assert.equal(response.status(), expected, `${method} ${path}: ${JSON.stringify(json.error)}`);
      return json.data;
    };
    async function waitFor(read, ready) {
      for (let turn = 0; turn < 100; turn += 1) {
        const state = await read();
        if (ready(state)) return state;
        await delay(100);
      }
      assert.fail('The live preview did not reach the expected state.');
    }
    await api('POST', '/auth/register', { data: { name: 'Stage H Review', email, password } }, 201);
    const { project } = await api('POST', '/projects', { data: {
      name: 'Stage H — Regional results', description: 'Persistent checkpoints and editable PowerPoint review',
    } }, 201);
    const { files: [file] } = await api('POST', `/projects/${project._id}/files/upload`, { multipart: {
      files: { name: 'regional-revenue.csv', mimeType: 'text/csv',
        buffer: Buffer.from('Region,Revenue,Cost\nNorth,120,65\nSouth,95,54\nWest,77,41\nEast,98,57\n') },
    } }, 201);
    await waitFor(() => api('GET', `/files/${file.id}`), ({ file }) => file.processingStatus === 'processed');
    const { presentation: created } = await api('POST', `/projects/${project._id}/presentation-plan`, { data: {
      title: 'Regional results', audience: 'Leadership', objective: 'Summarize regional performance', fileIds: [file.id], slideCount: 6,
    } }, 202);
    const path = `/presentations/${created.id}`;
    const read = async () => (await api('GET', path)).presentation;
    const planned = await waitFor(read, ({ status }) => status === 'planned');
    const baseline = structuredClone(planned.plan);
    // Keep the source-backed chart and table deterministic across mock fixtures.
    Object.assign(baseline.slides[3], { type: 'chart', title: 'Revenue by region',
      chartRecommendation: { chartType: 'column', description: 'Compare regional revenue.' } });
    Object.assign(baseline.slides[4], { type: 'table', title: 'Regional source data' });
    await api('PATCH', path, { data: { planVersion: 0, presentationPlan: baseline } });

    await page.goto(path);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const title = page.getByRole('textbox', { name: 'Presentation title' });
    await title.waitFor();
    await button('Version history').click();
    const history = page.getByRole('dialog', { name: 'Version history' });
    await history.getByRole('button', { name: /Initial plan/ }).waitFor();
    await history.getByLabel('Checkpoint name').fill('Source-backed baseline');
    await history.getByRole('button', { name: 'Save checkpoint' }).click();
    await history.getByText('Checkpoint saved', { exact: true }).waitFor();
    await history.getByRole('button', { name: 'Close' }).click();
    const firstDownload = page.waitForEvent('download');
    await button('Export PowerPoint').click();
    await firstDownload;
    const firstExport = (await read()).generation.artifact;
    assert.equal(firstExport.planVersion, 1);
    assert.ok(firstExport.versionId);

    await title.fill('Regional results — edited');
    await button('Save').click();
    await page.getByText('Saved', { exact: true }).waitFor();
    const edited = await read();
    assert.equal(edited.planVersion, 2);
    const reviewable = structuredClone(edited.plan);
    Object.assign(reviewable.slides[1], { type: 'text', title: 'Overview', subtitle: '', keyPoints: [],
      bodyContent: 'North reached 120.' });
    await api('PATCH', path, { data: { planVersion: 2, presentationPlan: reviewable, theme: 'dark' } });
    await page.reload();
    await button('Quality').click();
    await button('Run AI Review').click();
    await page.getByText('AI review current', { exact: true }).waitFor();
    const eligible = (await api('GET', `${path}/quality/refinements`)).refinement.eligibleFindingIds;
    assert.ok(eligible.length > 0, 'The short visible headline fixture must be eligible for refinement.');
    await button('Preview AI improvement').click();
    await button('Review AI proposal').click();
    const proposal = page.getByRole('dialog', { name: 'Review AI headline improvement' });
    assert.match(await proposal.getByRole('figure', { name: 'Proposed slide' }).innerText(), /Overview — North reached 120/);
    await proposal.getByRole('button', { name: 'Accept refinement' }).click();
    await page.getByText('AI refinement applied', { exact: true }).waitFor();
    const refined = await read();
    assert.equal(refined.planVersion, 4);

    const running = await api('POST', `${path}/generate`, { data: { planVersion: 4 } }, 202);
    await api('PATCH', path, { data: { planVersion: 4, presentationPlan: { ...refined.plan, title: 'Concurrent export edit' } } });
    const abandoned = await read();
    assert.equal(running.presentation.status, 'generating');
    assert.equal(abandoned.planVersion, 5);
    assert.equal(abandoned.generation.hasFile, false);
    await api('GET', `${path}/download?planVersion=4&jobId=${running.presentation.generation.jobId}`, {}, 409);

    await page.reload();
    await button('Version history').click();
    await history.getByRole('button', { name: /Source-backed baseline/ }).click();
    const historicalSlide = history.getByRole('region', { name: 'Historical slide preview' });
    assert.match(await historicalSlide.locator('.deck-element-title').innerText(), /Regional results/);
    await history.getByText('Presentation title changed.', { exact: true }).waitFor();
    await history.getByText('Theme changed.', { exact: true }).waitFor();
    await historicalSlide.getByLabel('Historical slide').selectOption('4');
    await historicalSlide.locator('table.deck-slide-table').waitFor();
    await history.getByRole('button', { name: 'Restore checkpoint' }).click();
    await history.getByRole('button', { name: 'Confirm restore' }).click();
    await page.getByText('Checkpoint restored', { exact: true }).waitFor();
    const restored = await read();
    assert.equal(restored.planVersion, 6);
    assert.equal(restored.visualStyle, 'professional');
    assert.equal(restored.plan.title, baseline.title);
    await waitFor(() => api('GET', `${path}/quality`), ({ quality }) => quality.status === 'current');
    assert.equal((await api('GET', `${path}/quality/critique`)).critique.status, 'stale');
    assert.equal((await api('GET', `${path}/quality/refinements`)).refinement.latest.status, 'stale');

    await button('Export details').click();
    const exportReview = page.getByRole('dialog', { name: 'Export details' });
    await exportReview.getByText('Outdated (revision 1)').waitFor();
    await exportReview.getByRole('button', { name: 'Close' }).click();
    const downloading = page.waitForEvent('download');
    await button('Regenerate PowerPoint').click();
    const fileDownload = await downloading;
    if (process.env.SLIDEFORGE_STAGE_H_LIVE_PPTX) await fileDownload.saveAs(process.env.SLIDEFORGE_STAGE_H_LIVE_PPTX);
    const JSZip = requireServer('jszip');
    const zip = await JSZip.loadAsync(await readFile(await fileDownload.path()));
    const xml = (file) => zip.file(file).async('string');
    assert.match(await xml('ppt/slides/slide4.xml'), /<c:chart /);
    assert.match(await xml('ppt/slides/slide5.xml'), /<a:tbl>/);
    assert.match(await xml('ppt/notesSlides/notesSlide2.xml'), /Talk through/);
    assert.match(await xml('ppt/slides/slide2.xml'), /Sources?:.*regional-revenue\.csv/);
    assert.equal(Object.keys(zip.files).filter((file) => /^ppt\/slides\/slide\d+\.xml$/.test(file)).length, 6);
    assert.ok(Object.keys(zip.files).some((file) => /^ppt\/embeddings\/.*\.xlsx$/.test(file)));
    await page.reload();
    await button('Download PPTX').waitFor();
    assert.equal((await read()).generation.artifact.planVersion, 6);
    assert.deepEqual(pageErrors, []);
    t.diagnostic(`${baseURL}${path} · ${email}`);
  });
