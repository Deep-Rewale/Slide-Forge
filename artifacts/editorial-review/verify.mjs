import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const clientRequire = createRequire(resolve(root, '../../client/package.json'));
const serverRequire = createRequire(resolve(root, '../../server/package.json'));
const { chromium } = clientRequire('playwright');
const sharp = serverRequire('sharp');
const out = join(root, 'screenshots');
await mkdir(out, { recursive: true });
const axe = process.env.AXE_CORE_JS || join(process.env.LOCALAPPDATA || '', 'Temp/opencode/editorial-qa/node_modules/axe-core/axe.min.js');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const base = 'http://127.0.0.1:5191';
const baseline = 'http://127.0.0.1:5192';
const report = { layouts: [], homepageParity: [], flows: [], accessibility: [], requests: [] };

async function picture(page, name, source) {
  await page.evaluate(() => document.fonts.ready);
  await page.locator('img:visible').evaluateAll((nodes) => Promise.all(nodes.map((node) => {
    const box = node.getBoundingClientRect();
    return box.top >= 0 && box.top < innerHeight && node.loading !== 'lazy' ? node.decode().catch(() => {}) : undefined;
  })));
  const path = join(out, `${name}.png`);
  await page.screenshot({ path, animations: 'disabled' });
  if (source) await sharp(path).resize({ width: 960 }).webp({ quality: 83 }).toFile(join(root, 'assets', `${source}.webp`));
}

async function go(page, screen) {
  if (page.url().startsWith(`${base}/review/`)) await page.locator(`[data-screen="${screen}"]`).click();
  else await page.goto(`${base}/review/#${screen}`);
  await page.locator(`[data-screen="${screen}"][aria-current]`).waitFor();
}

async function a11y(page, screen, mode) {
  if (!existsSync(axe)) return;
  await page.addScriptTag({ path: axe });
  const result = await page.evaluate(async () => (await globalThis.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  })).violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) })));
  report.accessibility.push({ screen, mode, violations: result });
}

async function homepageLayout(page, width) {
  await page.setViewportSize({ width, height: width < 600 ? 860 : 900 });
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const selectors = [
      '.forge-nav', '.forge-planet', '#signal-title', '.forge-hero-lede', '.forge-hero-actions',
      '.forge-hero .forge-primary', '.forge-hero .forge-secondary', '.forge-dashboard', '.forge-dash-chart',
      '.forge-intro', '#supported-files', '#how-it-works', '#features', '#examples', '#faq',
      '.forge-closing', '.forge-footer', '.forge-footer-links', '.forge-footer-wordmark',
    ];
    return Object.fromEntries(selectors.map((selector) => {
      const node = document.querySelector(selector);
      const { x, y, width, height } = node.getBoundingClientRect();
      const { fontFamily, fontSize, borderRadius } = getComputedStyle(node);
      return [selector, { x, y, width, height, fontFamily, fontSize, borderRadius, copy: node.innerText }];
    }));
  });
}

async function checkHome(page, width) {
  const original = await page.context().newPage();
  try {
    await original.goto(`${baseline}/#landing-main`);
    await original.locator('#signal-title').waitFor();
    const before = await homepageLayout(original, width);
    const after = await homepageLayout(page, width);
    for (const selector of Object.keys(before)) {
      assert.deepEqual(after[selector], before[selector], `Homepage changed at ${width}px: ${selector}`);
    }
    report.homepageParity.push({ width, matches: Object.keys(before).length });
    await a11y(original, `baseline-${width}`, 'original');
    await a11y(page, `homepage-${width}`, 'light');
  } finally {
    await original.close();
  }
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => report.requests.push({ origin: new URL(request.url()).origin, type: request.resourceType(), url: new URL(request.url()).pathname }));

  await page.goto(`${baseline}/#landing-main`);
  await page.locator('#signal-title').waitFor();
  await picture(page, 'homepage-before', 'home-before');

  await page.goto(`${base}/#landing-main`);
  await page.locator('#signal-title').waitFor();
  await picture(page, 'homepage-white', 'home-after');
  assert.equal(await page.locator('.forge-hero .forge-primary').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(13, 13, 13)');
  for (const target of ['.forge-hero', '#supported-files', '#examples', '#faq', '.forge-footer']) {
    assert.equal(await page.locator(target).evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(255, 255, 255)');
  }
  await checkHome(page, 1440);
  await page.locator('#supported-files').scrollIntoViewIfNeeded();
  await picture(page, 'homepage-paper-section');
  await page.locator('.forge-footer').scrollIntoViewIfNeeded();
  await picture(page, 'homepage-footer');
  assert.equal(await page.locator('.forge-footer video').count(), 0);
  assert.equal(await page.locator('.forge-footer .forge-footer-orbit').count(), 1);
  await page.locator('.forge-hero .forge-primary').click();
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  report.flows.push('Original homepage structure and illustration, white surfaces, black action, static footer and review registration link');

  const motion = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const moving = await motion.newPage();
  const movingRequests = [];
  moving.on('request', (request) => movingRequests.push(request.url()));
  await moving.addInitScript(() => {
    window.peakProgress = 0;
    new MutationObserver(() => {
      const current = Number(document.querySelector('.forge-opener-counter')?.getAttribute('aria-valuenow'));
      if (current) window.peakProgress = Math.max(window.peakProgress, current);
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-valuenow'] });
  });
  await moving.goto(`${base}/`);
  await moving.locator('.forge-opener-counter').waitFor();
  await picture(moving, 'homepage-opening');
  await moving.waitForFunction(() => window.peakProgress === 100, null, { timeout: 10_000 });
  await moving.locator('.forge-landing[data-intro="ready"]').waitFor();
  await moving.locator('.forge-footer').scrollIntoViewIfNeeded();
  assert.equal(await moving.locator('.forge-footer').evaluate((node) => node.getAnimations({ subtree: true }).length), 0);
  assert.ok(movingRequests.every((url) => !url.includes('cobalt-flare.mp4')));
  report.flows.push('Opening reaches 100; footer has no animations or video requests with motion enabled');
  await motion.close();

  const fixture = [
    { _id: '100000000000000000000001', name: 'Meet Halo', description: 'Lighting product launch', status: 'active', updatedAt: '2026-12-22T12:00:00.000Z' },
    { _id: '100000000000000000000002', name: 'After the loading dock', description: 'Waterfront editorial', status: 'active', updatedAt: '2026-12-20T12:00:00.000Z' },
    { _id: '100000000000000000000003', name: 'Material in motion', description: 'Lifestyle collection', status: 'archived', updatedAt: '2026-12-18T12:00:00.000Z' },
  ];
  const routePattern = `${baseline}/api/**`;
  await page.route(routePattern, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = path === '/api/auth/me' ? { user: { name: 'Alex Riley', id: '100000000000000000000010', email: 'alex@example.test' } }
      : path === '/api/projects' ? { projects: fixture }
        : { project: { ...fixture[0], presentations: [{ id: '100000000000000000000011', title: 'Meet Halo', status: 'generated', plan: true }] } };
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto(`${baseline}/dashboard`);
  await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
  await page.getByText('Lighting product launch').waitFor();
  await picture(page, 'dashboard-before', 'dashboard-before');
  await page.unroute(routePattern);

  for (const [mode, screen, name, asset] of [
    ['light', 'studio', 'signal-studio-light', 'dashboard-after'], ['dark', 'studio', 'signal-studio-dark'],
    ['light', 'atelier', 'presentation-atelier-light'], ['dark', 'atelier', 'presentation-atelier-dark'],
    ['light', 'adaptive', 'adaptive-workspace-light'], ['dark', 'adaptive', 'adaptive-workspace-dark'],
    ['light', 'auth', 'login-light'], ['dark', 'auth', 'login-dark'], ['dark', 'editor', 'editor-dark'],
    ['light', 'editor', 'editor-light'], ['light', 'components', 'component-showcase'],
    ['light', 'recovery', 'recovery-light'], ['light', 'compare', 'before-after'],
  ]) {
    await go(page, screen);
    await page.selectOption('#preview-theme', mode);
    await picture(page, name, asset);
    if (!['compare'].includes(screen)) await a11y(page, screen, mode);
  }

  await go(page, 'auth');
  await page.getByRole('button', { name: 'Registration', exact: true }).click();
  await picture(page, 'registration-light');
  assert.equal(await page.getByRole('heading', { name: 'Create your account' }).count(), 1);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).click();
  assert.match(await page.locator('#toast').innerText(), /No authentication request/);
  report.flows.push('Login, registration and Google preview stay local');

  await go(page, 'studio');
  await page.keyboard.press('Alt+s');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'deck-search');
  await page.getByRole('searchbox', { name: 'Search presentations' }).fill('halo');
  assert.equal(await page.locator('.work').count(), 1);
  await page.getByRole('searchbox', { name: 'Search presentations' }).fill('zz-not-found');
  await page.getByRole('heading', { name: 'No matches' }).waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.selectOption('#deck-filter', 'In review');
  assert.equal(await page.locator('.work').count(), 2);
  await page.selectOption('#deck-sort', 'Name');
  assert.equal(await page.locator('.work-title').first().innerText(), 'After the loading dock');
  await page.getByRole('button', { name: 'List view', exact: true }).click();
  assert.equal(await page.locator('#deck-results > .list').count(), 1);
  await page.getByRole('button', { name: 'Preview After the loading dock' }).click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Preview After the loading dock');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await page.getByLabel('Presentation name').fill('Review-only draft');
  await page.getByRole('button', { name: 'Preview creation' }).click();
  await page.getByRole('button', { name: 'Preview notifications' }).click();
  assert.match(await page.getByRole('dialog').innerText(), /sample draft was previewed/i);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open editor', exact: true }).click();
  await page.getByRole('heading', { name: 'Meet Halo', exact: true }).waitFor();
  await go(page, 'studio');
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Browse files', exact: true }).click(),
  ]);
  await picker.setFiles({ name: 'sample.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from('test') });
  await page.getByText('sample.pptx', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Remove sample.pptx' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sources', exact: true }).click();
  await page.locator('#file-picker').setInputFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from('test') });
  await page.getByText('sample.pdf').waitFor();
  await page.getByRole('button', { name: 'Remove sample.pdf' }).click();
  await page.getByText('No files selected.').waitFor();
  report.flows.push('Search shortcut, filter, sort, grid/list, dialog focus return, creation, activity, resume editor, direct file browsing and removal');

  for (const [label, selector] of [['Loading', '.skeleton'], ['Empty', '.empty'], ['Error', '.error-box']]) {
    await go(page, 'components');
    await page.getByRole('button', { name: `Show ${label.toLowerCase()} state`, exact: true }).click();
    await page.locator(selector).waitFor();
  }
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.locator('.work').first().waitFor();
  await go(page, 'editor');
  await page.getByRole('button', { name: 'Show slide 2' }).click();
  await page.getByRole('img', { name: 'Meet Halo, sample slide 2' }).waitFor();
  await page.getByRole('button', { name: 'Quality', exact: true }).click();
  await page.getByRole('heading', { name: 'Quality', exact: true }).waitFor();
  await page.selectOption('#editor-zoom', 'medium');
  assert.equal(await page.locator('.editor-canvas').getAttribute('data-zoom'), 'medium');
  await page.selectOption('#editor-zoom', 'fit');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.keyboard.press('Escape');
  report.flows.push('Loading/empty/error, retry, slide selection, inspector tabs and export dialog');

  for (const width of [1920, 1440, 1280, 820, 390, 320]) {
    await page.setViewportSize({ width, height: width < 600 ? 860 : 960 });
    for (const screen of ['studio', 'atelier', 'adaptive', 'auth', 'editor', 'components', 'compare', 'recovery', 'home']) {
      await go(page, screen);
      const sizes = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
      assert.ok(sizes.document <= sizes.viewport, `${screen} at ${width}px: ${JSON.stringify(sizes)}`);
      report.layouts.push({ width, screen });
    }
  }

  await page.setViewportSize({ width: 390, height: 860 });
  for (const [screen, name, mode] of [
    ['studio', 'signal-studio-mobile', 'light'], ['atelier', 'presentation-atelier-mobile', 'light'],
    ['adaptive', 'adaptive-workspace-mobile', 'light'], ['auth', 'auth-mobile', 'light'], ['editor', 'editor-mobile', 'light'],
  ]) {
    await go(page, screen);
    await page.selectOption('#preview-theme', mode);
    await picture(page, name);
    await a11y(page, `${screen}-mobile`, mode);
  }
  await page.goto(`${base}/#landing-main`);
  await page.locator('#signal-title').waitFor();
  await picture(page, 'homepage-mobile');
  await checkHome(page, 390);
  const mobileMenu = page.getByRole('button', { name: 'Open menu' });
  await mobileMenu.click();
  await page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Examples' }).click();
  await page.getByRole('button', { name: 'Preview Research findings' }).click();
  await page.getByRole('dialog', { name: 'Research findings' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Research findings' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Data', exact: true }).click();
  assert.equal(await page.getByRole('list', { name: 'Data supported formats' }).getByRole('listitem').count(), 2);
  await page.getByRole('button', { name: 'Is the PowerPoint editable?' }).click();
  await page.getByRole('region', { name: 'Is the PowerPoint editable?' }).getByText(/native PowerPoint text boxes/).waitFor();
  report.flows.push('Mobile menu, gallery dialog, supported-format filter and FAQ with reduced motion');

  await go(page, 'studio');
  await page.selectOption('#preview-theme', 'dark');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.selectOption('#preview-theme', 'system');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.locator('html[data-resolved-theme="dark"]').waitFor();
  assert.equal(await page.locator('body').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(13, 13, 13)');
  report.flows.push('Persistent appearance selection and system preference');
  assert.deepEqual(errors, []);
  assert.ok(report.requests.every(({ origin }) => [base, baseline, 'null'].includes(origin)));
  assert.equal(report.requests.filter(({ url }) => url.startsWith('/api/auth/google')).length, 0);
  report.errorCount = errors.length;
  const scanFailures = ({ violations }) => violations.flatMap(({ id, targets }) =>
    targets.map((target) => `${id}: ${JSON.stringify(target)}`));
  for (const scan of report.accessibility) {
    if (scan.screen.startsWith('baseline-')) continue;
    const original = report.accessibility.find(({ screen }) => screen === scan.screen.replace(/^homepage-/, 'baseline-') && screen.startsWith('baseline-'));
    const existing = new Set(original ? scanFailures(original) : []);
    const additions = scanFailures(scan).filter((issue) => !existing.has(issue));
    assert.deepEqual(additions, [], `New accessibility issues on ${scan.screen} (${scan.mode})`);
  }
  await context.close();
} finally {
  await browser.close();
  await writeFile(join(root, 'verification.json'), `${JSON.stringify({
    ...report,
    requests: [...new Set(report.requests.map(({ origin }) => origin))],
  }, null, 2)}\n`);
}
console.log(JSON.stringify({ layouts: report.layouts.length, flows: report.flows.length,
  axeChecks: report.accessibility.length, homepageParity: report.homepageParity, newViolations: 0 }));
