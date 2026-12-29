import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const presentationId = '100000000000000000000001';
const workspace = `/presentations/${presentationId}`;
const qualityPath = `${workspace}/quality`;
const allCategories = ['content', 'structure', 'readability', 'layout', 'consistency', 'data', 'completeness'];
const findings = [
  { id: 'empty-slide:2:1', severity: 'critical', category: 'content', slideNumber: 2,
    title: 'Empty slide', description: 'There is no visible content.', recommendation: 'Add content.' },
  { id: 'missing-opening:1:1', severity: 'warning', category: 'structure', slideNumber: 1,
    title: 'No opening title slide', description: 'The first slide is not a title slide.', recommendation: 'Add an opening title.' },
  { id: 'repeated-bullets:2:1', severity: 'info', category: 'content', slideNumber: 2,
    title: 'Repeated bullet points', description: 'Wording repeats.', recommendation: 'Keep the clearest point.' },
];

function report(presentationVersion, issues = findings, omitted = 0) {
  return {
    presentationId, presentationVersion, sourceRevisions: [], analysisVersion: '1.0.0',
    createdAt: '2026-11-28T12:00:00Z', updatedAt: '2026-11-28T12:00:00Z', status: 'complete',
    summary: {
      total: issues.length + omitted, slideCount: 2, omitted,
      severityCounts: { critical: 0, warning: 0, info: 0 },
      categoryCounts: Object.fromEntries(allCategories.map((value) => [value, 0])),
    },
    findings: issues,
  };
}

function qualityState(status, version = 1, issues = findings, omitted = 0) {
  const current = status === 'current';
  const savedReport = current ? report(version, issues, omitted) : null;
  if (savedReport) {
    for (const finding of issues) {
      savedReport.summary.severityCounts[finding.severity]++;
      savedReport.summary.categoryCounts[finding.category]++;
    }
    savedReport.summary.severityCounts.info += omitted;
    savedReport.summary.categoryCounts.content += omitted;
  }
  return {
    status, presentationId, presentationVersion: version, analysisVersion: '1.0.0',
    report: savedReport, reportStatus: current ? 'current' : status === 'stale' ? 'stale' : 'none',
    reanalysisAvailable: ['not_analyzed', 'stale', 'failed'].includes(status),
    job: { retryable: status === 'failed', error: status === 'failed' ? 'Analysis was interrupted. Try again.' : null },
  };
}

let vite;
let browser;
let base;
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

async function openWorkspace(t, { state = qualityState('not_analyzed'), viewport = { width: 1440, height: 900 } } = {}) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(5_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const slides = ['Launch', 'Milestones'].map((title, index) => ({
    slideNumber: index + 1, type: index ? 'text' : 'title', title, keyPoints: [],
    subtitle: '', bodyContent: '', speakerNotes: '', sourceReferences: [],
  }));
  const record = {
    id: presentationId, project: 'fixture-project', status: 'planned', planVersion: 1,
    plan: { title: 'Quality workspace fixture', slides },
    editorLimits: { slides: 60 }, generation: { hasFile: false },
  };
  const fixture = { state, posts: 0, polls: 0, saves: 0 };
  const success = (route, data) => route.fulfill({ json: { success: true, data } });
  await page.route('**/api/**', async (route) => {
    const method = route.request().method();
    const path = new URL(route.request().url()).pathname.slice('/api'.length);
    if (path === '/auth/me') return success(route, { user: { id: 'fixture-user', name: 'Quality tester' } });
    if (path === workspace) {
      if (method === 'PATCH') {
        const input = route.request().postDataJSON();
        assert.equal(input.planVersion, record.planVersion);
        fixture.saves++;
        record.plan = input.presentationPlan;
        record.planVersion++;
        fixture.state = qualityState('stale', record.planVersion);
      }
      return success(route, { presentation: record });
    }
    if (path === `${qualityPath}/analyze`) {
      fixture.posts++;
      if (fixture.analyze) await fixture.analyze();
      if (fixture.postStatus) {
        return route.fulfill({ status: fixture.postStatus, json: { success: false, error: { message: 'The response was interrupted.' } } });
      }
      return success(route, { quality: fixture.state });
    }
    if (path === `${qualityPath}/status`) {
      fixture.polls++;
      return success(route, { quality: { ...fixture.state, report: null } });
    }
    if (path === qualityPath) {
      const quality = fixture.read ? await fixture.read() : fixture.state;
      return success(route, { quality });
    }
    if (path === `${qualityPath}/critique` && method === 'GET') {
      return success(route, { critique: {
        presentationId, presentationVersion: record.planVersion, status: 'not_requested', reviewAvailable: true,
      } });
    }
    return route.fulfill({ status: 404, json: { success: false } });
  });
  await page.goto(`${base}${workspace}`);
  const toggle = page.getByRole('button', { name: 'Quality', exact: true });
  await toggle.waitFor();
  const panel = page.getByRole('complementary', { name: 'Quality' });
  const button = (name) => panel.getByRole('button', { name, exact: true });
  const notice = (text) => panel.getByText(text, { exact: true }).waitFor();
  return { page, toggle, panel, button, notice, fixture };
}

test('loading and duplicate clicks are guarded; refresh resumes an active job and picks up its report', async (t) => {
  const { page, toggle, button, notice, fixture } = await openWorkspace(t);
  const initial = Promise.withResolvers();
  t.after(initial.resolve);
  fixture.read = async () => { await initial.promise; return fixture.state; };
  await toggle.click();
  await notice('Loading quality status…');
  assert.equal(await button('Analyze presentation').count(), 0);
  initial.resolve();
  await notice('Not analyzed');
  await notice('This presentation has not been quality-checked.');

  const post = Promise.withResolvers();
  t.after(post.resolve);
  fixture.analyze = async () => { await post.promise; fixture.state = qualityState('queued'); };
  // Two events before a React render exercise the request guard itself.
  await button('Analyze presentation').evaluate((control) => { control.click(); control.click(); });
  await notice('Requesting analysis…');
  assert.ok(await button('Analysis in progress').isDisabled());
  post.resolve();
  await notice('Analysis is queued. You can keep editing while it waits.');
  assert.equal(fixture.posts, 1);

  await page.reload();
  fixture.state = qualityState('processing');
  await toggle.click();
  await notice('Checking the saved presentation. You can keep editing.');
  assert.ok(await button('Analysis in progress').isDisabled());
  fixture.state = qualityState('current');
  await notice('Quality summary');
  await notice('Current');
  assert.ok(fixture.polls > 0);
  assert.equal(fixture.posts, 1);
});

test('current summary and filters reflect the report; a finding selects and focuses the real slide', async (t) => {
  const { page, toggle, panel, button, notice } = await openWorkspace(t, { state: qualityState('current', 1, findings, 1) });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await notice('Quality summary');
  assert.ok(await panel.getByRole('heading', { name: 'Quality', exact: true })
    .evaluate((heading) => heading === document.activeElement));
  for (const label of ['4 findings · 2 slides checked', 'Critical 1', 'Warning 1', 'Info 2', 'Content 3',
    '1 finding was omitted from this report’s list.']) await notice(label);
  const list = panel.getByRole('list', { name: 'Quality findings' });
  const severity = panel.getByRole('combobox', { name: /^Severity/ });
  const category = panel.getByRole('combobox', { name: /^Category/ });
  assert.equal(await list.getByRole('listitem').count(), 3);
  await severity.selectOption('warning');
  await notice('Showing 1 of 3 listed findings.');
  assert.match(await list.innerText(), /No opening title slide/);
  await category.selectOption('content');
  await notice('No listed findings match these filters.');
  await severity.selectOption('info');
  assert.match(await list.innerText(), /Repeated bullet points/);
  await severity.selectOption('critical');
  await notice('There is no visible content.');
  await notice('Recommendation: Add content.');
  await button('View slide 2').focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Enter');
  const preview = page.getByRole('region', { name: 'Live slide preview' });
  await preview.getByText('Slide 02', { exact: true }).waitFor();
  assert.ok(await preview.evaluate((section) => section === document.activeElement));
  await notice('Current');
  assert.equal(await severity.inputValue(), 'critical');
});

test('failed analysis shows its safe error; retry can return a current report with zero findings', async (t) => {
  const { toggle, panel, button, notice, fixture } = await openWorkspace(t, { state: qualityState('failed') });
  fixture.analyze = () => { fixture.state = qualityState('current', 1, []); };
  await toggle.click();
  await notice('Analysis failed');
  assert.equal(await panel.getByRole('alert').innerText(), 'Analysis was interrupted. Try again.');
  await button('Retry analysis').click();
  await notice('No issues were found by the deterministic checks.');
  await notice('Current');
  await notice('0 findings · 2 slides checked');
  assert.equal(await panel.getByRole('list', { name: 'Quality findings' }).count(), 0);
  assert.equal(fixture.posts, 1);
});

test('an interrupted POST is checked against the server before another analysis can be requested', async (t) => {
  const { toggle, panel, button, notice, fixture } = await openWorkspace(t);
  fixture.analyze = () => { fixture.state = qualityState('processing'); };
  fixture.postStatus = 503;
  await toggle.click();
  await button('Analyze presentation').click();
  await notice('Quality check unavailable');
  assert.equal(await panel.getByRole('alert').innerText(), 'The response was interrupted.');
  assert.equal(await button('Analyze presentation').count(), 0);
  await button('Check quality status').click();
  await notice('Checking the saved presentation. You can keep editing.');
  assert.equal(fixture.posts, 1);
  fixture.state = qualityState('current');
  await notice('Current');
});

test('leaving the inspector during a pending analysis does not replace editor state', async (t) => {
  const { page, toggle, button, notice, fixture } = await openWorkspace(t);
  const post = Promise.withResolvers();
  const requested = Promise.withResolvers();
  const completed = Promise.withResolvers();
  t.after(post.resolve);
  fixture.analyze = async () => {
    requested.resolve();
    await post.promise;
    fixture.state = qualityState('current');
    completed.resolve();
  };
  await toggle.click();
  await button('Analyze presentation').click();
  await requested.promise;
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const title = page.getByRole('textbox', { name: 'Slide title' });
  await title.waitFor();
  post.resolve();
  await completed.promise;
  assert.equal(await title.inputValue(), 'Launch');
  await toggle.click();
  await notice('Current');
  assert.equal(fixture.posts, 1);
});

test('unsaved edits hide findings, autosave invalidates the old response, and undo/redo still edit the slide', async (t) => {
  const { page, toggle, panel, button, notice, fixture } = await openWorkspace(t, { state: qualityState('current') });
  await toggle.click();
  await notice('Quality summary');
  const oldResponse = Promise.withResolvers();
  const oldReadStarted = Promise.withResolvers();
  fixture.read = async () => {
    const oldState = fixture.state;
    fixture.read = null;
    oldReadStarted.resolve();
    await oldResponse.promise;
    return oldState;
  };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await oldReadStarted.promise;
  const title = page.getByRole('textbox', { name: 'Presentation title' });
  await title.fill('Edited presentation');
  await notice('The previous report does not cover your unsaved edits.');
  assert.ok(await button('Rerun analysis').count() === 0 || await button('Rerun analysis').isDisabled());
  assert.equal(await button('View slide 2').count(), 0);
  try {
    await notice('The previous report no longer matches the saved presentation or its sources.');
  } finally {
    oldResponse.resolve();
  }
  await notice('Stale');
  assert.equal(fixture.saves, 1);
  assert.equal(await panel.getByRole('heading', { name: 'Quality summary' }).count(), 0);
  assert.ok(await button('Rerun analysis').isEnabled());
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await title.inputValue(), 'Quality workspace fixture');
  await page.getByRole('button', { name: 'Redo' }).click();
  assert.equal(await title.inputValue(), 'Edited presentation');

  fixture.analyze = () => { fixture.state = qualityState('current', fixture.state.presentationVersion); };
  await button('Rerun analysis').click();
  await notice('Current');
  await button('View slide 2').first().click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const slideTitle = page.getByRole('textbox', { name: 'Slide title' });
  assert.equal(await slideTitle.inputValue(), 'Milestones');
  await slideTitle.fill('Updated milestones');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await slideTitle.inputValue(), 'Milestones');
  await page.getByRole('button', { name: 'Redo' }).click();
  assert.equal(await slideTitle.inputValue(), 'Updated milestones');
});

test('the narrow inspector fits the viewport; source-only staleness removes links and slide navigation closes the panel', async (t) => {
  const { page, toggle, panel, button, notice, fixture } = await openWorkspace(t, {
    state: qualityState('current'), viewport: { width: 390, height: 844 },
  });
  await toggle.click();
  await notice('Current');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth));
  assert.equal(await panel.getByRole('button', { name: 'Close panel' }).isVisible(), true);

  // Same plan version; the API knows the source revisions stopped matching.
  fixture.state = qualityState('stale');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await notice('Stale');
  assert.equal(await button('View slide 2').count(), 0);
  fixture.analyze = () => { fixture.state = qualityState('current'); };
  await button('Rerun analysis').click();
  await notice('Current');
  await button('View slide 2').first().click();
  const preview = page.getByRole('region', { name: 'Live slide preview' });
  await preview.getByText('Slide 02', { exact: true }).waitFor();
  assert.ok(await preview.evaluate((section) => section === document.activeElement));
  assert.equal(await panel.isVisible(), false);
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth));
});

test('resizing from the canvas corner updates the inspector as a single undoable edit', async (t) => {
  const { page } = await openWorkspace(t);
  const preview = page.getByRole('region', { name: 'Live slide preview' });
  await preview.getByRole('button', { name: 'Slide title' }).click();
  const width = page.getByRole('slider', { name: 'Width', exact: true });
  const initial = Number(await width.inputValue());
  const bounds = await preview.locator('.deck-resize-handle').boundingBox();
  assert.ok(bounds);
  await page.mouse.move(bounds.x + bounds.width * .7, bounds.y + bounds.height * .7);
  await page.mouse.down();
  await page.mouse.move(bounds.x - 55, bounds.y, { steps: 5 });
  assert.equal(await preview.locator('[data-resizing]').count(), 1);
  await page.mouse.up();
  assert.ok(Number(await width.inputValue()) < initial);
  await page.getByRole('button', { name: 'Undo' }).click();
  await preview.getByRole('button', { name: 'Slide title' }).click();
  assert.equal(Number(await width.inputValue()), initial);
});
