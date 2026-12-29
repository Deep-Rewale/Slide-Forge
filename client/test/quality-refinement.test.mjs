import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { makeFixPlan, theme } from '../../server/test/quality-fix-fixtures.mjs';

const id = '700000000000000000000001';
const proposalId = '56022e54-8a83-4d21-86a4-ac557d099b1c';
const path = `/presentations/${id}`;
const qualityPath = `${path}/quality`;
const refinements = `${qualityPath}/refinements`;
const analyzedAt = '2026-12-02T07:00:00.000Z';
const headline = 'Overview — Regional revenue reached 121.';
const finding = {
  id: 'ai-a0000000000000000000', scope: 'slide', slideNumber: 2, category: 'clarity', topic: 'weak-message',
  severity: 'warning', confidence: 'moderate', title: 'Clarify the heading', explanation: 'The title is vague.',
  suggestion: 'Echo a key detail.', evidence: [{ slideNumber: 2, field: 'Body excerpt', excerpt: 'Regional revenue reached 121.' }],
  sourceReferences: [],
};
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

async function openEditor(t, viewport = { width: 1440, height: 900 }) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const plan = makeFixPlan();
  Object.assign(plan.slides[1], { title: 'Overview', subtitle: '' });
  const record = { id, project: 'fixture', plan, planVersion: 1, visualStyle: theme.id,
    status: 'planned', editorLimits: { slides: 60 }, generation: { hasFile: false } };
  const fixture = { record, status: 'none', critique: 'current', quality: 'current',
    requests: 0, applies: 0, rejects: 0, saves: 0 };
  const expiry = new Date(Date.now() + 30 * 60_000).toISOString();
  const proposal = { id: proposalId, planVersion: 1, findingId: finding.id, expiresAt: expiry, unresolved: [],
    operation: { kind: 'replace-slide-title', slideNumber: 2, element: 'title', optionId: 'body', original: 'Overview',
      proposed: headline, excerpt: 'Regional revenue reached 121.', reason: 'state-topic' } };
  const ok = (route, data) => route.fulfill({ json: { success: true, data } });
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const routePath = new URL(req.url()).pathname.slice(4);
    const method = req.method();
    if (routePath === '/auth/me') return ok(route, { user: { id: 'local', name: 'Fixture' } });
    if (routePath === path) {
      if (method === 'PATCH') {
        const body = req.postDataJSON();
        assert.equal(body.planVersion, record.planVersion);
        record.planVersion++;
        record.plan = body.presentationPlan;
        fixture.saves++;
        fixture.quality = 'stale';
        fixture.critique = 'stale';
        if (fixture.status === 'ready') fixture.status = 'stale';
      }
      return ok(route, { presentation: record });
    }
    if (routePath === `${qualityPath}/critique`) {
      return ok(route, { critique: { presentationId: id, presentationVersion: record.planVersion,
        status: fixture.critique, reviewAvailable: fixture.critique === 'stale',
        report: fixture.critique === 'current' ? { analyzedAt, audienceReviewed: true,
          findings: [finding, { ...finding, id: 'ai-other', scope: 'presentation', slideNumber: null, title: 'Deck-level advice' }] } : null } });
    }
    if (routePath === qualityPath || routePath === `${qualityPath}/status`) {
      const report = { presentationId: id, presentationVersion: record.planVersion, updatedAt: new Date().toISOString(),
        summary: { slideCount: 6, total: 0, omitted: 0, severityCounts: { critical: 0, warning: 0, info: 0 }, categoryCounts: {} }, findings: [] };
      return ok(route, { quality: { presentationId: id, presentationVersion: record.planVersion, status: fixture.quality,
        reportStatus: fixture.quality, report: fixture.quality === 'current' && routePath === qualityPath ? report : null } });
    }
    if (routePath === refinements || routePath === `${refinements}/${proposalId}/status`) {
      if (method === 'POST') {
        assert.deepEqual(req.postDataJSON(), { planVersion: 1, critiqueAnalyzedAt: analyzedAt, findingId: finding.id });
        fixture.requests++;
        fixture.status = 'queued';
      }
      return ok(route, { refinement: { presentationVersion: record.planVersion, critiqueAnalyzedAt: analyzedAt,
        providerAvailable: true, ...(method === 'GET' && routePath === refinements && { eligibleFindingIds: [finding.id] }),
        latest: fixture.status === 'none' ? null : { id: proposalId, findingId: finding.id,
          status: fixture.status, proposal: fixture.status === 'ready' && routePath === refinements ? proposal : null,
          error: fixture.status === 'failed' ? 'No valid AI proposal was returned.' : null } } });
    }
    if (routePath === `${refinements}/${proposalId}/apply`) {
      fixture.applies++;
      assert.deepEqual(req.postDataJSON(), { planVersion: 1, confirmed: true });
      if (fixture.conflict) {
        fixture.status = 'stale';
        return route.fulfill({ status: 409, json: { success: false, error: { message: 'The proposal became stale.' } } });
      }
      record.planVersion++;
      record.plan = { ...record.plan, slides: record.plan.slides.with(1, { ...record.plan.slides[1], title: headline }) };
      fixture.status = 'applied';
      fixture.quality = 'queued';
      fixture.critique = 'stale';
      return ok(route, { presentation: record, refinement: { id: proposalId, status: 'applied' } });
    }
    if (routePath === `${refinements}/${proposalId}/reject`) {
      assert.deepEqual(req.postDataJSON(), { planVersion: 1 });
      fixture.rejects++;
      fixture.status = 'rejected';
      return ok(route, { refinement: { id: proposalId, status: 'rejected' } });
    }
    return route.fulfill({ status: 404, json: { success: false } });
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const notice = (value) => page.getByText(value, { exact: true }).waitFor();
  const dialog = page.getByRole('dialog', { name: 'Review AI headline improvement' });
  await page.goto(`${base}${path}`);
  await button('Quality').click();
  return { page, button, notice, dialog, fixture };
}

test('generation, visual before/after and confirmed authoritative edit with one undo and redo', async (t) => {
  const { page, button, notice, dialog, fixture } = await openEditor(t);
  await button('Preview AI improvement').waitFor();
  assert.equal(await button('Preview AI improvement').count(), 1);
  assert.equal(fixture.requests, 0);
  await button('Preview AI improvement').click();
  await notice('AI refinement queued');
  fixture.status = 'processing';
  await notice('Generating AI refinement…');
  fixture.status = 'ready';
  await button('Review AI proposal').click();
  assert.equal(await dialog.getByRole('figure', { name: 'Original slide' }).locator('.deck-element-title').innerText(), 'Overview');
  assert.equal(await dialog.getByRole('figure', { name: 'Proposed slide' }).locator('.deck-element-title').innerText(), headline);
  assert.ok(await dialog.locator('mark').isVisible());
  assert.equal(fixture.record.plan.slides[1].title, 'Overview');
  assert.equal(fixture.applies, 0);
  await dialog.getByRole('button', { name: 'Accept refinement' }).click();
  await notice('AI refinement applied');
  const preview = page.getByRole('region', { name: 'Live slide preview' }).locator('.deck-element-title');
  assert.equal(await preview.innerText(), headline);
  assert.equal(fixture.saves, 0);
  await notice('AI review is stale');
  await button('Analysis in progress').waitFor();
  fixture.quality = 'current';
  await page.getByRole('heading', { name: 'Quality summary' }).waitFor();
  await button('Undo').click();
  assert.equal(await preview.innerText(), 'Overview');
  assert.ok(await button('Undo').isDisabled());
  await notice('Saved');
  assert.equal(fixture.record.plan.slides[1].title, 'Overview');
  await button('Redo').click();
  assert.equal(await preview.innerText(), headline);
  await notice('Saved');
  assert.equal(fixture.saves, 2);
  await page.reload();
  await button(`02 ${headline}`).click();
  assert.equal(await preview.innerText(), headline);
  assert.ok(await button('Undo').isDisabled());
});

test('dirty drafts, mobile rejection, retry and a stale conflict never write a proposed slide', async (t) => {
  const { page, button, notice, dialog, fixture } = await openEditor(t, { width: 375, height: 812 });
  await button('Preview AI improvement').waitFor();
  await page.getByRole('textbox', { name: 'Presentation title' }).fill('Unsaved author edit');
  await notice('Unsaved changes');
  assert.equal(await button('Preview AI improvement').count(), 0);
  await button('Undo').click();
  await button('Preview AI improvement').click();
  await notice('AI refinement queued');
  fixture.status = 'failed';
  await notice('AI refinement failed');
  await button('Retry AI refinement').click();
  await notice('AI refinement queued');
  fixture.status = 'ready';
  await button('Review AI proposal').click();
  assert.ok(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth));
  await dialog.getByRole('button', { name: 'Reject refinement' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await notice('AI refinement rejected');
  assert.equal(fixture.rejects, 1);
  await button('Preview AI improvement').click();
  await notice('AI refinement queued');
  fixture.status = 'ready';
  await button('Review AI proposal').click();
  fixture.conflict = true;
  await dialog.getByRole('button', { name: 'Accept refinement' }).click();
  await notice('The proposal became stale.');
  await notice('This proposal is no longer available for this revision. Close the preview and check the latest status.');
  assert.equal(await dialog.getByRole('button', { name: 'Accept refinement' }).count(), 0);
  assert.equal(fixture.record.plan.slides[1].title, 'Overview');
  assert.equal(fixture.saves, 0);
});
