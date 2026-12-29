import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { analyzePresentationQuality } from '../../server/src/services/presentation/quality/qualityEngine.js';
import { makeFixPlan, theme } from '../../server/test/quality-fix-fixtures.mjs';

const id = 'f00000000000000000000001';
const workspace = `/presentations/${id}`;
const qualityPath = `${workspace}/quality`;
const critiquePath = `${qualityPath}/critique`;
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

const note = {
  id: 'ai-slide', scope: 'slide', slideNumber: 2, category: 'evidence', severity: 'warning',
  confidence: 'limited', title: 'Clarify the comparison period',
  explanation: 'The period is ambiguous in the available excerpt.', suggestion: 'Explain which period the reported values represent.',
  evidence: [{ slideNumber: 2, field: 'Body excerpt', excerpt: 'Regional revenue reached 121.' }],
  sourceReferences: [{ fileId: id, refKey: 'csv:r2', fileName: 'metrics.csv', label: 'Row 2' }],
};
const deckNote = {
  ...note, id: 'ai-deck', scope: 'presentation', slideNumber: null, category: 'narrative', severity: 'info',
  title: 'Strengthen the framing', explanation: 'The opening does not provide context for the sequence.', sourceReferences: [],
};

async function openEditor(t, initial = 'not_requested', viewport = { width: 1440, height: 900 }) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  page.setDefaultTimeout(6_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const plan = makeFixPlan();
  const record = { id, project: 'fixture-project', plan, planVersion: 1, visualStyle: theme.id,
    status: 'planned', editorLimits: { slides: 60 }, generation: { hasFile: false } };
  const fixture = { record, critique: initial, quality: 'not_analyzed', posts: 0, polls: 0, saves: 0, others: [] };
  const success = (route, data) => route.fulfill({ json: { success: true, data } });
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const method = req.method();
    const path = new URL(req.url()).pathname.slice(4);
    if (path === '/auth/me') return success(route, { user: { id: 'reviewer', name: 'Reviewer' } });
    if (path === workspace) {
      if (method === 'PATCH') {
        fixture.saves++;
        const input = req.postDataJSON();
        record.plan = input.presentationPlan;
        assert.equal(input.planVersion, record.planVersion++);
        fixture.quality = 'stale';
        if (fixture.critique !== 'not_requested') fixture.critique = 'stale';
      }
      return success(route, { presentation: record });
    }
    if ([critiquePath, `${critiquePath}/status`].includes(path)) {
      if (method === 'POST') {
        assert.deepEqual(req.postDataJSON(), { planVersion: record.planVersion });
        fixture.posts++;
        fixture.critique = 'queued';
      }
      if (path.endsWith('/status')) fixture.polls++;
      return success(route, { critique: {
        presentationId: id, presentationVersion: record.planVersion,
        status: fixture.critique, reviewAvailable: ['not_requested', 'failed', 'stale'].includes(fixture.critique),
        report: fixture.critique === 'current' && path === critiquePath
          ? { analyzedAt: '2026-12-02T07:00:00Z', audienceReviewed: false, findings: [note, deckNote] } : null,
        error: fixture.critique === 'failed' ? 'The AI provider could not complete the review.' : null,
      } });
    }
    if ([qualityPath, `${qualityPath}/analyze`, `${qualityPath}/status`].includes(path)) {
      if (method === 'POST') fixture.quality = 'current';
      const report = fixture.quality === 'current' && !path.endsWith('/status') ? analyzePresentationQuality({
        presentationId: id, presentationVersion: record.planVersion, visualStyle: record.visualStyle, plan: record.plan, now: 1000,
      }) : null;
      return success(route, { quality: { presentationId: id, presentationVersion: record.planVersion,
        status: fixture.quality, reportStatus: fixture.quality, report, reanalysisAvailable: !report } });
    }
    if (!['GET', 'HEAD'].includes(method)) fixture.others.push(`${method} ${path}`);
    return route.fulfill({ status: 404, json: { success: false } });
  });
  await page.goto(`${base}${workspace}`);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Quality').click();
  const panel = page.getByRole('region', { name: 'AI critique' });
  const notice = (value) => panel.getByText(value, { exact: true }).waitFor();
  return { page, panel, button, notice, fixture };
}

test('an explicit review shows queued and processing states, filters findings and navigates without editing', async (t) => {
  const { page, panel, button, notice, fixture } = await openEditor(t);
  await notice('AI review not requested');
  assert.equal(fixture.posts, 0);
  await button('Run AI Review').evaluate((element) => { element.click(); element.click(); });
  await notice('AI review queued');
  fixture.critique = 'processing';
  await notice('AI review processing');
  fixture.critique = 'current';
  await notice('AI review current');
  const list = panel.getByRole('list', { name: 'AI critique findings' });
  assert.equal(await list.getByRole('listitem').count(), 2);
  await notice('Strengthen the framing');
  await panel.getByLabel('AI review category').selectOption('evidence');
  assert.equal(await list.getByRole('listitem').count(), 1);
  await panel.getByLabel('AI review severity').selectOption('info');
  await notice('No AI findings match these filters.');
  await panel.getByLabel('AI review severity').selectOption('warning');
  await notice('AI confidence: limited');
  await panel.getByText('Supporting evidence', { exact: true }).click();
  await notice('metrics.csv · Row 2');
  await button('View affected slide 2').click();
  assert.equal(await button('02 Quarterly review 2').getAttribute('aria-current'), 'step');
  assert.equal(await page.getByRole('button', { name: /apply ai/i }).count(), 0);
  assert.equal(fixture.posts, 1);
  assert.ok(fixture.polls >= 2);
  assert.equal(fixture.saves, 0);
  assert.deepEqual(fixture.others, []);
});

test('failure and retry stay independent of deterministic analysis, then edits hide stale advice', async (t) => {
  const { page, panel, button, notice, fixture } = await openEditor(t, 'failed');
  await notice('AI review failed');
  await button('Analyze presentation').click();
  await page.getByRole('heading', { name: 'Quality summary' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Preview fix', exact: true }).count(), 2);
  await button('Retry AI Review').click();
  await notice('AI review queued');
  fixture.critique = 'current';
  await notice('AI review current');
  await page.getByRole('textbox', { name: 'Presentation title' }).fill('Revised purpose');
  await notice('AI review is stale');
  assert.equal(await panel.getByRole('list', { name: 'AI critique findings' }).count(), 0);
  await button('Save').click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await notice('AI review is stale');
  await button('Run AI Review').waitFor();
  assert.equal(fixture.posts, 1);
  assert.equal(fixture.saves, 1);
  assert.deepEqual(fixture.others, []);
});

test('provider-unavailable state fits the mobile inspector without blocking deterministic checks', async (t) => {
  const { page, panel, button, notice, fixture } = await openEditor(t, 'unavailable', { width: 375, height: 812 });
  await notice('AI review unavailable');
  assert.equal(await panel.getByRole('button', { name: 'Run AI Review' }).count(), 0);
  await button('Analyze presentation').click();
  await page.getByRole('heading', { name: 'Quality summary' }).waitFor();
  assert.equal(fixture.posts, 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
