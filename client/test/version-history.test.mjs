import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { makeFixPlan } from '../../server/test/quality-fix-fixtures.mjs';

const id = '700000000000000000000002';
const versionId = '56022e54-8a83-4d21-86a4-ac557d099b1c';
const jobId = '56022e54-8a83-4d21-86a4-ac557d099b5d';
const deckPath = `/presentations/${id}`;
const versionsPath = `${deckPath}/versions`;
let browser, vite, base;

before(async () => {
  vite = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  await vite.listen();
  base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await vite?.close();
});

async function open(t, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  const plan = makeFixPlan();
  const metadata = { id: versionId, name: 'Baseline', reason: 'named', title: plan.title, planVersion: 1,
    createdAt: new Date().toISOString(), slideCount: plan.slides.length, theme: 'professional' };
  const record = { id, project: 'fixture', plan: { ...plan, title: 'Edited deck' }, visualStyle: 'dark',
    status: 'planned', planVersion: 2, editorLimits: { slides: 60 }, generation: { hasFile: false } };
  const fixture = { record, patches: 0, restores: 0, downloads: 0, exports: 0, writes: 0, sourceWarning: null };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const ok = (data) => route.fulfill({ json: { success: true, data } });
    switch (url.pathname.slice(4)) {
      case '/auth/me': return ok({ user: { id: 'local', name: 'Fixture' } });
      case deckPath:
        if (method === 'PATCH') {
          const body = req.postDataJSON();
          assert.equal(body.planVersion, record.planVersion);
          record.plan = body.presentationPlan ?? record.plan;
          record.visualStyle = body.theme ?? record.visualStyle;
          record.planVersion++;
          fixture.patches++;
        }
        return ok({ presentation: record });
      case versionsPath:
        if (method === 'POST') {
          fixture.writes++;
          assert.equal(req.postDataJSON().name, 'My saved checkpoint');
          assert.equal(req.postDataJSON().planVersion, record.planVersion);
          return ok({ version: metadata, deduplicated: false });
        }
        return ok({ versions: [metadata], next: null, planVersion: record.planVersion });
      case `${versionsPath}/${versionId}`:
        return ok({ version: { ...metadata, plan }, planVersion: record.planVersion, matchesCurrent: false,
          canRestore: !fixture.sourceWarning, sourceWarning: fixture.sourceWarning,
          comparison: { themeChanged: true, titleChanged: true, changed: [], historicalOnly: [], currentOnly: [], uncertain: false } });
      case `${versionsPath}/${versionId}/restore`:
        assert.deepEqual(req.postDataJSON(), { planVersion: record.planVersion, confirmed: true });
        fixture.restores++;
        record.plan = plan;
        record.visualStyle = 'professional';
        record.planVersion++;
        record.generation = { stale: true, hasFile: false, planVersion: 2 };
        return ok({ presentation: record, restoredVersionId: versionId });
      case `${deckPath}/generate`:
        assert.deepEqual(req.postDataJSON(), { planVersion: record.planVersion });
        record.status = 'generating';
        record.generation = { hasFile: false, jobId };
        fixture.exports++;
        return ok({ presentation: record });
      case `${deckPath}/status`:
        if (fixture.exports === 1) {
          record.status = 'planned';
          record.plan = { ...record.plan, title: 'Saved in another tab' };
          record.planVersion++;
          return ok({ status: { state: 'queued', status: 'planned' } });
        }
        record.status = 'generated';
        record.generation = { hasFile: true, artifact: { jobId }, stale: false };
        return ok({ status: { state: 'generated', status: 'generated' } });
      case `${deckPath}/download`:
        assert.equal(url.searchParams.get('jobId'), jobId);
        assert.equal(Number(url.searchParams.get('planVersion')), record.planVersion);
        fixture.downloads++;
        return route.fulfill({ contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', body: 'pptx' });
      case `${deckPath}/export-review`:
        return ok({ exportReview: { planVersion: record.planVersion, generatedPlanVersion: record.planVersion,
          hasFile: true, stale: false, qualityStatus: 'current', unresolved: 4, critiqueStatus: 'stale', refinementStatus: 'stale' } });
      default: return route.fulfill({ status: 404, json: { success: false } });
    }
  });
  await page.goto(`${base}${deckPath}`);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const field = page.getByRole('textbox', { name: 'Presentation title' });
  await field.waitFor();
  return { page, button, field, fixture };
}

test('mobile checkpoint preview is read-only and confirmed restore is one undoable edit', async (t) => {
  const { page, button, field, fixture } = await open(t, 375);
  await button('Version history').click();
  const dialog = page.getByRole('dialog', { name: 'Version history' });
  await dialog.getByRole('button', { name: /Baseline/ }).click();
  const preview = dialog.getByRole('region', { name: 'Historical slide preview' });
  assert.equal(await preview.locator('.deck-element-title').innerText(), fixture.record.plan.slides[0].title);
  assert.equal(await preview.getByRole('button').count(), 0);
  await preview.getByLabel('Historical slide').selectOption('1');
  assert.equal(await preview.locator('.deck-element-title').innerText(), fixture.record.plan.slides[1].title);
  await dialog.getByText('Theme changed.', { exact: true }).waitFor();
  assert.equal(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth), true);
  await dialog.getByRole('button', { name: 'Restore checkpoint' }).click();
  await dialog.getByRole('button', { name: 'Cancel restore' }).click();
  assert.equal(fixture.restores, 0);
  await dialog.getByRole('button', { name: 'Restore checkpoint' }).click();
  await dialog.getByRole('button', { name: 'Confirm restore' }).click();
  await page.getByText('Checkpoint restored', { exact: true }).waitFor();
  assert.equal(fixture.patches, 0);
  assert.equal(await field.inputValue(), 'Quarterly review');
  await button('Undo').click();
  assert.equal(await field.inputValue(), 'Edited deck');
  await page.getByText('Saved', { exact: true }).waitFor();
  await button('Redo').click();
  await page.getByText('Saved', { exact: true }).waitFor();
  assert.equal(fixture.record.plan.title, 'Quarterly review');
  assert.equal(fixture.patches, 2);
  fixture.sourceWarning = 'The historical source files are unavailable.';
  await button('Version history').click();
  await dialog.getByRole('button', { name: /Baseline/ }).click();
  await dialog.getByText(fixture.sourceWarning).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Restore checkpoint' }).isDisabled(), true);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.count(), 0);
  assert.equal(await button('Version history').evaluate((node) => document.activeElement === node), true);
});

test('named checkpoint and export details are advisory; competing save stops automatic download', async (t) => {
  const { page, button, field, fixture } = await open(t, 1440);
  await button('Version history').click();
  await page.getByLabel('Checkpoint name').fill('My saved checkpoint');
  await button('Save checkpoint').click();
  await page.getByText('Checkpoint saved', { exact: true }).waitFor();
  assert.equal(fixture.writes, 1);
  await button('Close').click();
  await button('Export details').click();
  await page.getByText('current · 4 findings', { exact: true }).waitFor();
  await button('Close').click();
  await button('Export PowerPoint').click();
  await page.getByText('The presentation changed during export. Export the current revision to download it.').waitFor();
  assert.equal(fixture.downloads, 0);
  assert.equal(await field.inputValue(), 'Saved in another tab');
  const download = page.waitForEvent('download');
  await button('Export PowerPoint').click();
  await download;
  assert.equal(fixture.downloads, 1);
});
