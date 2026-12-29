import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { analyzePresentationQuality } from '../../server/src/services/presentation/quality/qualityEngine.js';
import { planQualityFixes } from '../../server/src/services/presentation/quality/qualityFixEngine.js';
import { makeFixPlan, theme } from '../../server/test/quality-fix-fixtures.mjs';

const id = '500000000000000000000001';
const path = `/presentations/${id}`;
const token = 'a'.repeat(64);
let vite, browser, base;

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

async function openEditor(t, viewport = { width: 1440, height: 900 }) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(5_000);
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const plan = makeFixPlan();
  plan.slides[0].type = 'agenda'; // independent manual finding
  const record = {
    id, plan, planVersion: 1, visualStyle: theme.id, project: 'fixture-project',
    editorLimits: { slides: 60, tableRows: 18, tableColumns: 10 }, generation: { hasFile: false },
  };
  const fixture = { record, previews: 0, applies: 0, saves: 0, status: 'current' };
  const currentReport = () => analyzePresentationQuality({
    presentationId: id, presentationVersion: record.planVersion, plan: record.plan,
    visualStyle: record.visualStyle, now: record.planVersion * 1000,
  });
  const success = (route, data) => route.fulfill({ json: { success: true, data } });
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url()).pathname.slice(4);
    if (url === '/auth/me') return success(route, { user: { id: 'owner', name: 'Fixture' } });
    if (url === path) {
      if (route.request().method() === 'PATCH') {
        const input = route.request().postDataJSON();
        assert.equal(input.planVersion, record.planVersion);
        fixture.saves++;
        record.planVersion++;
        record.plan = input.presentationPlan ?? record.plan;
        fixture.status = 'stale';
      }
      return success(route, { presentation: record });
    }
    if (url === `${path}/quality` || url === `${path}/quality/status`) {
      const report = currentReport();
      return success(route, { quality: {
        presentationId: id, presentationVersion: record.planVersion,
        status: fixture.status, reportStatus: fixture.status === 'current' ? 'current' : 'stale',
        report: fixture.status === 'current' && url.endsWith('/quality') ? report : null,
        reanalysisAvailable: fixture.status === 'stale',
      } });
    }
    if (url === `${path}/quality/critique` && route.request().method() === 'GET') {
      return success(route, { critique: {
        presentationId: id, presentationVersion: record.planVersion, status: 'not_requested', reviewAvailable: true,
      } });
    }
    if (url === `${path}/quality/fixes/preview` || url === `${path}/quality/fixes/apply`) {
      const input = route.request().postDataJSON();
      const report = currentReport();
      assert.equal(input.planVersion, record.planVersion);
      assert.equal(input.reportUpdatedAt, report.updatedAt);
      const findings = input.findingIds.map((findingId) => report.findings.find(({ id }) => id === findingId));
      const result = planQualityFixes({ plan: record.plan, theme, findings });
      assert.ok(result.plan);
      if (url.endsWith('/preview')) {
        fixture.previews++;
        return success(route, { preview: { presentationVersion: record.planVersion, operations: result.operations, confirmationToken: token } });
      }
      fixture.applies++;
      assert.equal(input.confirmed, true);
      assert.equal(input.confirmationToken, token);
      await fixture.waitApply?.();
      if (fixture.failApply) {
        if (fixture.remoteEdit) {
          record.planVersion++;
          fixture.status = 'stale';
        }
        return route.fulfill({ status: 409, json: { success: false, error: { message: 'The reviewed revision changed. Preview again.' } } });
      }
      record.planVersion++;
      record.plan = result.plan;
      fixture.status = 'queued';
      return success(route, { presentation: record, appliedFindingIds: input.findingIds });
    }
    return route.fulfill({ status: 404, json: { success: false } });
  });
  await page.goto(`${base}${path}`);
  await page.getByRole('button', { name: 'Quality', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Quality', exact: true });
  await panel.getByRole('heading', { name: 'Quality summary' }).waitFor();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const dialog = (name) => page.getByRole('dialog', { name, exact: true });
  const notices = (text) => page.getByText(text, { exact: true });
  const finding = (slide) => panel.getByRole('listitem').filter({ has: button(`View slide ${slide}`) });
  return { page, panel, button, dialog, notices, finding, fixture };
}

test('single preview requires explicit confirmation, locks editing, changes the live slide and is undoable/redoable', async (t) => {
  const { page, panel, button, dialog, notices, finding, fixture } = await openEditor(t);
  assert.equal(await panel.getByRole('button', { name: 'Preview fix', exact: true }).count(), 2);
  assert.equal(await panel.getByRole('listitem').filter({ hasText: 'No opening title slide' }).getByRole('button', { name: 'Preview fix' }).count(), 0);
  await button('View slide 2').click();
  const liveTitle = page.locator('.deck-element-title').and(page.getByRole('button', { name: /^Slide title:/ }));
  const y = () => liveTitle.evaluate((element) => element.style.top);
  const originalY = await y();
  const preview = finding(2).getByRole('button', { name: 'Preview fix' });
  await preview.click();
  const modal = dialog('Preview quality fix');
  await modal.getByRole('table', { name: 'Before and after for slide 2 Title' }).waitFor();
  assert.equal(fixture.applies, 0);
  assert.equal(await y(), originalY);
  await modal.getByRole('button', { name: 'Cancel' }).click();
  await modal.waitFor({ state: 'hidden' });
  assert.ok(await preview.evaluate((element) => element === document.activeElement));
  await preview.click();
  const release = Promise.withResolvers();
  fixture.waitApply = () => release.promise;
  t.after(release.resolve);
  await modal.getByRole('button', { name: 'Apply fix', exact: true }).click();
  await modal.getByRole('button', { name: 'Applying fixes…' }).waitFor();
  assert.ok(await button('Export PowerPoint').isDisabled());
  assert.equal(fixture.applies, 1);
  release.resolve();
  await notices('Quality fix applied').waitFor();
  await panel.getByText('Analysis in progress', { exact: true }).first().waitFor();
  const fixedY = await y();
  assert.notEqual(fixedY, originalY);
  assert.equal(fixture.saves, 0);
  fixture.status = 'current';
  await panel.getByText('Current', { exact: true }).waitFor();

  await button('Undo').click();
  assert.equal(await y(), originalY);
  assert.equal(await panel.getByRole('button', { name: 'Preview fix', exact: true }).count(), 0);
  await button('Save').click();
  await notices('Saved').waitFor();
  await panel.getByText('Stale', { exact: true }).waitFor();
  await button('Redo').click();
  assert.equal(await y(), fixedY);
  await button('Save').click();
  await notices('Saved').waitFor();
  await panel.getByText('Stale', { exact: true }).waitFor();
  assert.equal(fixture.saves, 2);
  await page.reload();
  await button('02 Quarterly review 2').click();
  assert.equal(await y(), fixedY);
  assert.ok(await button('Undo').isDisabled());
});

test('mobile batch uses one confirmation and one undo, with no horizontal overflow', async (t) => {
  const { page, panel, button, dialog, notices, fixture } = await openEditor(t, { width: 375, height: 812 });
  const original = fixture.record.plan;
  for (const checkbox of await panel.getByRole('checkbox', { name: /Select Content boxes overlap/ }).all()) await checkbox.check();
  await button('Preview selected fixes').click();
  const modal = dialog('Preview selected quality fixes');
  await modal.getByRole('table').last().waitFor();
  assert.equal(await modal.getByRole('table').count(), 2);
  assert.ok(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth));
  await modal.getByRole('button', { name: 'Apply selected fixes' }).click();
  await notices('2 quality fixes applied').waitFor();
  assert.equal(fixture.applies, 1);
  assert.equal(fixture.saves, 0);
  assert.equal(await panel.getByRole('checkbox').count(), 0);
  await button('Undo').click();
  assert.ok(await button('Undo').isDisabled());
  await button('Save').click();
  await notices('Saved').waitFor();
  assert.deepEqual(fixture.record.plan.slides[1].textPlacement, original.slides[1].textPlacement);
  assert.deepEqual(fixture.record.plan.slides[2].textPlacement, original.slides[2].textPlacement);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('a dirty or stale workspace cannot apply; an apply conflict keeps the draft and requires reload for external edits', async (t) => {
  const { page, panel, button, dialog, notices, finding, fixture } = await openEditor(t);
  await page.getByRole('textbox', { name: 'Presentation title' }).fill('An unsaved edit');
  await notices('Unsaved changes').waitFor();
  assert.equal(await panel.getByRole('button', { name: 'Preview fix' }).count(), 0);
  await button('Undo').click();
  await finding(2).getByRole('button', { name: 'Preview fix' }).click();
  fixture.failApply = true;
  fixture.remoteEdit = true;
  await dialog('Preview quality fix').getByRole('button', { name: 'Apply fix' }).click();
  await notices('The reviewed revision changed. Preview again.').waitFor();
  await panel.getByText(/changed outside this workspace/).waitFor();
  assert.equal(await panel.getByRole('button', { name: 'Preview fix' }).count(), 0);
  assert.equal(await page.getByRole('textbox', { name: 'Presentation title' }).inputValue(), fixture.record.plan.title);
  assert.equal(fixture.saves, 0);
  await page.reload();
  await button('Quality').click();
  await button('Rerun analysis').waitFor();
});
