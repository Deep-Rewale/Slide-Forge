import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { workflow } from '../src/components/landing/landingContent.js';

const deckId = '100000000000000000000001';
const paths = ['how-it-works', 'source-verification', 'features', 'examples', 'supported-files', 'faq',
  'story-upload', 'story-understand', 'story-create', 'story-edit', 'story-refine', 'story-export', 'signal-title'];
const oldAsset = /(?:productStoryScene|GLTFLoader|RoomEnvironment|signalTypeMotion|signal-[\w-]+\.(?:glb|webp))/;
const landingAsset = /\/(?:LandingPage|axonRenderer|deckRibbonRenderer|inter-latin|instrument-serif|barlow-latin|space-grotesk-latin|cobalt-flare|footer-meadow)-[\w-]+\.(?:js|css|woff2|mp4|jpg|webp)$/;
let output;
let server;
let browser;
let base;

before(async () => {
  output = await mkdtemp(join(tmpdir(), 'slideforge-home-'));
  await build({ build: { outDir: output }, logLevel: 'error' });
  server = await preview({ build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  base = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
  if (output) await rm(output, { force: true, recursive: true });
});

async function openPage(t, { width = 1440, height = 900, signedIn = false, reducedMotion = 'reduce', touch = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion, hasTouch: touch, isMobile: touch });
  const requests = new Set();
  const errors = [];
  page.setDefaultTimeout(12_000);
  page.on('request', (request) => requests.add(request.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/^Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route((url) => url.origin === base && url.pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: {
      ...response.headers(),
      'Content-Security-Policy': [
        "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
        "font-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'",
        "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
      ].join('; '),
    } });
  });
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const ok = (data) => route.fulfill({ json: { success: true, data } });
    const project = { _id: 'sample-project', name: 'Quarterly review project', status: 'active', presentations: [] };
    if (path === '/api/auth/me') return signedIn
      ? ok({ user: { id: 'fixture-user', name: 'Dashboard user' } })
      : route.fulfill({ status: 401, json: { success: false } });
    if (path === '/api/projects') return ok({ projects: [project] });
    if (path === '/api/projects/sample-project') return ok({ project });
    if (path === '/api/projects/sample-project/files') return ok({ files: [] });
    if (path === '/api/health') return ok({});
    if (path === `/api/presentations/${deckId}`) return ok({ presentation: {
      id: deckId, project: 'sample-project', planVersion: 1, status: 'planned', generation: { hasFile: false },
      editorLimits: { slides: 60 },
      plan: { title: 'Quarterly review workspace', slides: [{
        slideNumber: 1, type: 'title', title: 'Quarterly review', subtitle: '', bodyContent: '',
        keyPoints: [], speakerNotes: '', sourceReferences: [],
      }] },
    } });
    return route.fulfill({ status: 404, json: { success: false } });
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  return { page, requests };
}

async function showHome(page, hash = '') {
  await page.goto(base + '/' + hash);
  await page.getByRole('heading', { level: 1, name: 'Turn any file into a presentation.' }).waitFor();
}

async function inView(page, id) {
  await page.waitForFunction((id) => {
    const target = document.getElementById(id);
    if (!target) return false;
    const top = target.getBoundingClientRect().top;
    return top >= 67 && top <= 125;
  }, id);
}

test('the hero has meaningful guest destinations and all legacy links resolve', async (t) => {
  const { page, requests } = await openPage(t);
  await showHome(page);
  for (const [region, name] of [
    ['.forge-header', 'Get Started'], ['.forge-hero', 'Try for free'], ['.forge-closing', 'Create a presentation'],
  ]) {
    assert.equal(await page.locator(region).getByRole('link', { name, exact: true }).getAttribute('href'), '/register');
  }
  for (const id of paths) assert.equal(await page.locator(`#${id}`).count(), 1, id);
  assert.equal([...requests].some((url) => oldAsset.test(url)), false);
  assert.ok([...requests].every((url) => url.startsWith(base)));
  const gzipped = await Promise.all([...requests].filter((url) => /\/assets\/.*\.(?:js|css)$/.test(url))
    .map(async (url) => gzipSync(await readFile(join(output, 'assets', basename(url)))).length));
  console.log(`Homepage JS + CSS, unique requests: ${(gzipped.reduce((a, b) => a + b, 0) / 1000).toFixed(2)} kB gzip`);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'How it works' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/#how-it-works');
  await inView(page, 'how-it-works');
  await page.getByRole('link', { name: 'See source verification' }).click();
  await page.waitForURL('**/#source-verification');
  await inView(page, 'source-verification');
  await page.locator('#source-verification').getByRole('heading', { name: 'Present with confidence.' }).waitFor();
  const current = page.getByRole('navigation', { name: 'Primary' }).locator('[aria-current="location"]');
  await current.filter({ hasText: 'Features' }).waitFor();
  await page.locator('#examples').evaluate(section => section.scrollIntoView({ behavior: 'instant' }));
  await current.filter({ hasText: 'Examples' }).waitFor();
  assert.equal(new URL(page.url()).hash, '#source-verification');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  assert.equal(await page.locator('.forge-landing').count(), 0);
});

test('the first visit exposes the hero and CTA even while the editor image is pending', async (t) => {
  const { page, requests } = await openPage(t, { reducedMotion: 'no-preference' });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/editor-research-*.webp', async route => {
    await gate;
    await route.continue().catch(() => {});
  });
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Try for free' }).waitFor();
    assert.equal(await page.locator('.forge-opener-stage, .forge-hero canvas, .forge-hero video').count(), 0);
    assert.equal(await page.locator('.showcase-slide img').evaluate(img => img.complete), false);
    assert.equal(await page.locator('.forge-hero-copy').evaluate(el => getComputedStyle(el).animationName), 'none');
    assert.ok(![...requests].some(url => /(?:axonRenderer|deckRibbonRenderer|architecture)-/.test(url)));
  } finally {
    release();
  }
  await page.getByRole('link', { name: 'Try for free' }).click();
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  await page.goBack();
  await page.getByRole('link', { name: 'Try for free' }).waitFor();
});

test('preview categories work by touch and keyboard without shifting the page', async (t) => {
  const { page } = await openPage(t, { width: 390, height: 844, touch: true });
  await showHome(page);
  const tabs = page.getByRole('tablist', { name: 'Presentation previews' });
  const selected = tabs.getByRole('tab', { selected: true });
  const photos = new Set();
  await tabs.getByRole('tab', { name: 'Business Update' }).tap();
  for (const name of ['Business Update', 'Research Report', 'Pitch Deck', 'Marketing Strategy', 'Product Presentation']) {
    const panel = page.getByRole('tabpanel', { name });
    const src = await panel.locator('.showcase-slide img').evaluate(async img => { await img.decode(); return img.currentSrc; });
    photos.add(src);
    assert.equal(await selected.textContent(), name);
    assert.ok(await selected.evaluate(node => {
      const item = node.getBoundingClientRect(), strip = node.parentElement.getBoundingClientRect();
      return item.left >= strip.left - 1 && item.right <= strip.right + 1 && scrollY === 0;
    }));
    await page.keyboard.press('ArrowRight');
  }
  assert.equal(photos.size, 5);
  assert.equal(await selected.textContent(), 'Business Update');
  await page.keyboard.press('End');
  assert.equal(await selected.textContent(), 'Product Presentation');
  await page.keyboard.press('Home');
  assert.equal(await selected.textContent(), 'Business Update');
});

test('the editor straightens and reverses with native scroll without changing the hero height', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page);
  const stage = page.locator('.showcase-stage');
  const progress = (value) => page.waitForFunction(value =>
    Number(document.querySelector('.showcase-stage').style.getPropertyValue('--showcase-progress')) === value, value);
  const heroHeight = () => page.locator('.forge-hero').evaluate(element => element.offsetHeight);
  const image = page.locator('#showcase-preview img');
  await image.evaluate(img => img.decode());
  const height = await heroHeight();
  await progress(0);
  const tilted = await stage.locator('.showcase-editor').evaluate(element => getComputedStyle(element).transform);
  assert.match(tilted, /^matrix3d/);
  await page.evaluate(() => scrollTo({ top: 460, behavior: 'instant' }));
  await progress(1);
  assert.notEqual(await stage.locator('.showcase-editor').evaluate(element => getComputedStyle(element).transform), tilted);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await progress(0);
  assert.equal(await stage.locator('.showcase-editor').evaluate(element => getComputedStyle(element).transform), tilted);
  assert.equal(await heroHeight(), height);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await stage.locator('.showcase-editor').evaluate(element => getComputedStyle(element).transform), 'none');
});

test('a new deck can start its 700 ms wipe before the previous one finishes', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page);
  const tabs = page.getByRole('tablist', { name: 'Presentation previews' });
  await tabs.getByRole('tab', { name: 'Pitch Deck' }).click();
  const layer = page.locator('.showcase-slide[data-status="revealing"]');
  const duration = await layer.evaluate(element => {
    const wipe = element.getAnimations()[0];
    wipe.pause();
    wipe.currentTime = 350;
    return wipe.effect.getTiming().duration;
  });
  assert.equal(duration, 700);
  await page.keyboard.press('End');
  const current = page.getByRole('tabpanel', { name: 'Product Presentation' });
  await layer.waitFor();
  assert.equal(await current.locator('[data-status="revealing"]').count(), 2);
  await current.and(page.locator('[aria-busy="false"]')).waitFor();
  assert.equal(await current.locator('img').count(), 1);
  assert.match(await current.locator('img').getAttribute('alt'), /Meet Halo/);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Home');
  const reduced = page.getByRole('tabpanel', { name: 'Business Update' });
  await reduced.and(page.locator('[aria-busy="false"]')).waitFor();
  assert.equal(await reduced.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
});

test('navbar text draws a reversible underline on hover without outlining the navbar', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page);
  const nav = page.locator('.forge-nav');
  const account = nav.getByRole('link', { name: 'Sign in' });
  const label = '.forge-nav .forge-nav-account .forge-nav-label';
  const atScale = (scale) => page.waitForFunction(({ label, scale }) =>
    new DOMMatrix(getComputedStyle(document.querySelector(label), '::after').transform).a === scale, { label, scale });
  assert.equal(await nav.evaluate(node => getComputedStyle(node).borderTopWidth), '0px');
  await atScale(0);
  await account.hover();
  assert.deepEqual(await account.locator('.forge-nav-label').evaluate(node => {
    const style = getComputedStyle(node, '::after');
    return [style.transitionProperty, style.transitionDuration];
  }), ['transform', '0.36s']);
  await atScale(1);
  await page.mouse.move(3, 3);
  await atScale(0);
  await page.keyboard.press('Tab');
  await account.focus();
  assert.equal(await account.evaluate(node => getComputedStyle(node).outlineStyle), 'none');
  await atScale(1);
});

test('the floating navbar clears the hero and anchored sections on desktop, tablet and phone', async (t) => {
  const { page } = await openPage(t);
  for (const width of [1440, 1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await showHome(page);
    await page.evaluate(() => document.fonts.ready);
    const nav = page.locator('.forge-nav');
    const bar = await nav.boundingBox();
    assert.ok(bar.y > 0 && bar.x > 0 && Math.abs(bar.width + 2 * bar.x - width) < 1);
    for (const selector of ['h1', '.showcase-editor']) {
      assert.ok((await page.locator(selector).boundingBox()).y > bar.y + bar.height);
    }
    const target = page.locator('#how-it-works');
    await target.evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
    assert.equal((await nav.boundingBox()).y, bar.y);
    assert.ok((await target.boundingBox()).y > bar.y + bar.height);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  }
});

test('first FAQ jump clears the lazy ribbon, and the home logo works without a fragment', async (t) => {
  for (const touch of [false, true]) {
    const { page } = await openPage(t, { width: touch ? 390 : 1440, height: touch ? 844 : 900, touch, reducedMotion: 'no-preference' });
    await showHome(page);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => scrollTo({ top: 950, behavior: 'instant' }));
    await page.locator('.forge-nav > a').click();
    await page.waitForFunction(() => scrollY === 0 && document.activeElement.id === 'landing-main');
    if (touch) await page.getByRole('button', { name: 'Open menu' }).tap();
    const nav = page.getByRole('navigation', { name: touch ? 'Mobile' : 'Primary' });
    await nav.getByRole('link', { name: 'FAQ' }).click();
    await page.waitForURL('**/#faq');
    await page.waitForFunction(() => {
      const faq = document.getElementById('faq');
      return Math.abs(faq.getBoundingClientRect().top - parseFloat(getComputedStyle(faq).scrollMarginTop)) < 1 &&
        document.activeElement === faq;
    });
    if (touch) await page.getByRole('button', { name: 'Open menu' }).tap();
    await nav.locator('[aria-current="location"][href="#faq"]').waitFor();
    await nav.getByRole('link', { name: 'Examples' }).click();
    await inView(page, 'examples');
  }
});

test('mobile menu reversal and breakpoint changes keep the focused destination reachable', async (t) => {
  const { page } = await openPage(t, { width: 768, reducedMotion: 'no-preference' });
  await showHome(page);
  const toggle = page.locator('.forge-menu-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => {
    const opacity = Number(getComputedStyle(document.querySelector('.forge-mobile-menu')).opacity);
    return opacity > 0 && opacity < 1;
  });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  const link = page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Features' });
  await link.focus();
  await page.setViewportSize({ width: 941, height: 900 });
  await page.locator('.forge-nav-links [href="#features"]:focus').waitFor();
  await page.setViewportSize({ width: 940, height: 900 });
  await page.locator('.forge-menu-toggle[aria-expanded="false"]:focus').waitFor();
});

test('direct fragments and Back/Forward preserve anchors through scope changes', async (t) => {
  const { page } = await openPage(t);
  await showHome(page, '#story-edit');
  await inView(page, 'story-edit');
  const exportStep = page.getByRole('button', { name: /Export and present/ });
  await exportStep.and(page.locator('[aria-current="step"]')).waitFor();
  await exportStep.click();
  await page.waitForURL('**/#story-export');
  await inView(page, 'story-export');
  await page.locator('.forge-hero').getByRole('link', { name: 'Try for free' }).click();
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  await page.goBack();
  await page.waitForURL('**/#story-export');
  await inView(page, 'story-export');
  await page.goForward();
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
});

test('the features grid keeps the review deep links and keyboard access to the source example', async (t) => {
  const { page } = await openPage(t);
  await showHome(page, '#story-refine');
  await inView(page, 'source-verification');
  const verify = page.getByRole('button', { name: 'Verify a claim' });
  await verify.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Alpine summer: source example' });
  await dialog.getByText(/Bookings!B5/).waitFor();
  await dialog.getByText('AI summary').waitFor();
  await dialog.getByText('AI recommendation').waitFor();
  await dialog.getByText(/Summer brief\.pdf · Page 2/).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await verify.evaluate(node => node === document.activeElement));
  await page.getByRole('link', { name: 'View examples' }).click();
  await page.waitForURL('**/#examples');
  await inView(page, 'examples');
});

test('features use one or two columns and defer the four product captures without moving the gallery', async (t) => {
  for (const width of [1440, 768, 390, 320]) {
    const { page, requests } = await openPage(t, { width, height: 840 });
    await showHome(page);
    await page.evaluate(() => document.fonts.ready);
    assert.ok(![...requests].some(url => /capability-.*\.webp/.test(url)));
    const galleryTop = () => page.locator('#examples').evaluate(node => node.getBoundingClientRect().top + scrollY);
    const top = await galleryTop();
    const features = page.locator('#features');
    await features.evaluate(node => node.scrollIntoView({ behavior: 'instant' }));
    const cards = features.getByRole('article');
    await cards.last().getByRole('img').waitFor();
    const boxes = await cards.evaluateAll(async nodes => Promise.all(nodes.map(async node => {
      const image = node.querySelector('img');
      await image.decode();
      const { x, y, width } = node.getBoundingClientRect();
      return { x, y, width, alt: image.alt, gap: image.getBoundingClientRect().top - node.querySelector('h3').nextElementSibling.getBoundingClientRect().bottom };
    })));
    assert.equal(boxes.length, 4);
    assert.ok(boxes.every(box => box.alt && box.gap > 0));
    if (width >= 768) {
      const [a, b, c, d] = boxes;
      assert.ok(a.width > b.width && c.width < d.width && a.y === b.y && c.y === d.y);
    } else {
      assert.ok(boxes.every((box, i) => box.x === boxes[0].x && (!i || box.y > boxes[i - 1].y)));
    }
    assert.equal(await galleryTop(), top);
  }
});

test('feature cards reverse their scroll reveal and follow hover without moving the grid', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page, '#features');
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('#features article');
  const first = cards.first();
  const panel = first.locator('.forge-feature-panel');
  const revealAt = (top) => first.evaluate(async (card, top) => {
    scrollTo({ top: scrollY + card.getBoundingClientRect().top - top, behavior: 'instant' });
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const surface = getComputedStyle(card.firstElementChild);
    return Number(surface.opacity);
  }, top);
  const partial = await revealAt(520);
  assert.ok(partial > .38 && partial < 1);
  assert.equal(await revealAt(160), 1);
  assert.ok(Math.abs((await revealAt(520)) - partial) < .01);
  await revealAt(160);

  const gridBox = await first.boundingBox();
  await first.hover({ position: { x: 130, y: 110 } });
  await page.waitForFunction(() =>
    Number(getComputedStyle(document.querySelector('.forge-feature-panel'), '::before').opacity) === 1);
  assert.match(await panel.evaluate(element => getComputedStyle(element).transform), /^matrix3d/);
  const glareX = () => first.evaluate(element => element.style.getPropertyValue('--feature-glare-x'));
  const left = parseFloat(await glareX());
  await first.hover({ position: { x: 530, y: 180 } });
  assert.ok(parseFloat(await glareX()) > left);
  assert.deepEqual(await first.boundingBox(), gridBox);
  await page.mouse.move(5, 5);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.forge-feature-panel')).transform === 'none');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await first.hover({ position: { x: 130, y: 110 } });
  assert.equal(await panel.evaluate(element => getComputedStyle(element).transform), 'none');
  assert.equal(await panel.evaluate(element => getComputedStyle(element).animationName), 'none');
});

test('the gallery opens illustrative decks, switches slides and restores keyboard focus', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page, '#examples');
  await inView(page, 'examples');
  const preview = page.getByRole('button', { name: 'Preview Quarterly sales review', exact: true });
  await preview.focus();
  const paper = await preview.evaluate(el => getComputedStyle(el).backgroundColor);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Quarterly sales review' });
  await dialog.waitFor();
  assert.equal(await dialog.locator('.forge-detail-slide').evaluate(el => getComputedStyle(el).backgroundColor), paper);
  const duration = await dialog.locator('.forge-detail-slide').evaluate(artwork => artwork.getAnimations()[0]?.effect.getTiming().duration);
  assert.equal(duration, 460);
  await dialog.getByRole('button', { name: 'Outline', exact: true }).click();
  await dialog.getByText(/^Outline & next steps:/).waitFor();
  await page.keyboard.press('ArrowLeft');
  const firstSlide = dialog.getByRole('button', { name: /Preview/, pressed: true });
  assert.ok(await firstSlide.evaluate(el => el === document.activeElement));
  assert.match(await dialog.ariaSnapshot(), /North: 48, East: 62, South: 71, West: 84/);
  await page.keyboard.press('ArrowRight');
  assert.equal(await dialog.getByRole('button', { name: /Outline/, pressed: true }).count(), 1);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await preview.evaluate((button) => button === document.activeElement));
  assert.notEqual(await preview.evaluate(button => getComputedStyle(button).boxShadow), 'none');
  const cards = page.locator('.forge-deck-card');
  assert.equal(await cards.count(), 8);
  assert.ok(await cards.evaluateAll(buttons => buttons.every(button =>
    button.offsetHeight === button.querySelector('.forge-deck-media').offsetHeight)));
  await page.getByRole('link', { name: 'Browse all decks' }).click();
  await page.waitForURL('**/#example-decks');
  assert.deepEqual(await page.locator('.forge-gallery-index').allTextContents(), ['Featured decks', 'More examples']);
  await page.waitForFunction(() => {
    const grid = document.getElementById('example-decks');
    const top = grid.getBoundingClientRect().top;
    return top >= 65 && top <= 89 && getComputedStyle(grid).pointerEvents !== 'none';
  });
  const idleBox = await preview.boundingBox();
  await preview.hover({ position: { x: 22, y: 26 } });
  await page.waitForFunction(() => {
    const card = document.querySelector('.forge-deck-card[data-spotlight]');
    return card && getComputedStyle(card, '::before').opacity === '1' &&
      getComputedStyle(card.querySelector('.forge-deck-pointer')).opacity === '1';
  });
  const follower = preview.locator('.forge-deck-pointer');
  assert.equal(await follower.getAttribute('aria-hidden'), 'true');
  assert.equal(await follower.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  assert.equal(await preview.evaluate(el => getComputedStyle(el).cursor), 'none');
  const mask = () => preview.evaluate(card => getComputedStyle(card, '::before').maskImage);
  const spotlightColor = card => card.evaluate(el => getComputedStyle(el, '::before').backgroundColor);
  const blueSpotlight = await spotlightColor(preview);
  assert.notEqual(blueSpotlight, 'rgba(0, 0, 0, 0)');
  const maskCenter = async () => (await mask()).match(/at ([\d.]+)px ([\d.]+)px/).slice(1).map(value => Math.round(Number(value)));
  assert.deepEqual(await maskCenter(), [22, 26]);
  await preview.hover({ position: { x: 124, y: 84 } });
  assert.deepEqual(await maskCenter(), [124, 84]);
  const pointerBox = await follower.boundingBox();
  assert.ok(Math.abs(pointerBox.x - idleBox.x - 124) < 1 && Math.abs(pointerBox.y - idleBox.y - 84) < 1);
  assert.deepEqual(await preview.boundingBox(), idleBox);
  const sand = page.getByRole('button', { name: 'Preview Market entry brief', exact: true });
  await sand.hover();
  assert.notEqual(await spotlightColor(sand), blueSpotlight);
  await page.mouse.move(3, 3);
  await page.waitForFunction(() => {
    const card = document.querySelector('.forge-deck-card');
    return getComputedStyle(card, '::before').opacity === '0' &&
      getComputedStyle(card.querySelector('.forge-deck-pointer')).opacity === '0';
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preview.hover();
  assert.equal(await mask(), 'none');
  assert.equal(await follower.evaluate(el => getComputedStyle(el).display), 'none');
  assert.equal(await preview.evaluate(el => getComputedStyle(el).cursor), 'pointer');
});

test('phone deck previews keep both the artwork and controls in place on a slide change', async (t) => {
  const { page } = await openPage(t, { width: 320, height: 568, touch: true });
  await showHome(page, '#example-decks');
  const cards = page.locator('#examples .forge-deck-card');
  const widths = await cards.evaluateAll(items => items.map(item => item.getBoundingClientRect().width));
  assert.equal(new Set(widths).size, 1);
  const dialog = page.getByRole('dialog');
  for (const card of await cards.all()) {
    await card.tap();
    const outline = dialog.getByRole('button', { name: /Outline/ });
    const artwork = dialog.locator('.forge-slide');
    const slide = await artwork.boundingBox();
    const control = await outline.boundingBox();
    assert.ok(Math.abs(slide.width / slide.height - 16 / 9) < .01);
    assert.ok(control.y + control.height <= 568 && control.x + control.width <= 320);
    await outline.tap();
    assert.deepEqual(await artwork.boundingBox(), slide);
    assert.deepEqual(await outline.boundingBox(), control);
    await dialog.getByRole('button', { name: 'Close preview' }).tap();
    assert.ok(await card.evaluate(el => el === document.activeElement));
  }
  await cards.first().tap();
  await page.setViewportSize({ width: 568, height: 320 });
  const switcher = dialog.getByRole('group', { name: 'Example slides' });
  const controls = await switcher.boundingBox();
  assert.ok(controls.y >= 0 && controls.y + controls.height <= 320);
  await switcher.getByRole('button', { name: /Outline/ }).tap();
  await dialog.getByRole('button', { name: 'Close preview' }).tap();
});

test('the Vante ribbon follows native scroll in both directions and lands six interactive decks', async (t) => {
  const { page, requests } = await openPage(t, { reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('slideforge.dashboard.theme', 'dark'));
  await showHome(page, '#examples');
  const track = page.locator('.forge-ribbon-track[data-ribbon="active"]');
  await track.waitFor();
  assert.ok([...requests].some((url) => /\/deckRibbonRenderer-/.test(url)));

  async function at(progress) {
    await track.evaluate((node, progress) => {
      const stage = node.querySelector('.forge-ribbon-stage');
      const inset = parseFloat(getComputedStyle(stage).top);
      const start = node.getBoundingClientRect().top + window.scrollY - inset;
      const grid = node.querySelector('#example-decks');
      scrollTo({ top: Math.ceil(start + progress * (node.clientHeight - grid.clientHeight)), behavior: 'instant' });
    }, progress);
    await page.waitForFunction((progress) => {
      const track = document.querySelector('.forge-ribbon-track');
      return Math.abs(Number(track.style.getPropertyValue('--reel-progress')) - progress) < .006;
    }, progress);
    return track.locator('.forge-ribbon-headline span').first().evaluate((node) => getComputedStyle(node).translate);
  }

  const early = await at(.33);
  assert.notEqual(await at(.55), early);
  await at(.33);
  assert.ok(await track.locator('canvas').evaluate((node) => node.width > 1000));
  await at(.8);
  const canvas = await track.locator('canvas').boundingBox();
  const grid = await track.locator('#example-decks').boundingBox();
  assert.equal(grid.y, canvas.y, 'the two layers share their origin during the crossfade');
  const artFilter = locator => locator.evaluate(node => getComputedStyle(node).filter);
  assert.equal(await artFilter(track.locator('canvas')), 'none');
  assert.equal(await artFilter(track.locator('.forge-slide').first()), 'invert(1)');
  await at(1);
  await track.and(page.locator('[data-grid-ready="true"]')).waitFor();
  const featured = page.getByRole('list', { name: 'Featured presentation examples' });
  assert.equal(await featured.getByRole('listitem').count(), 6);
  assert.equal(await featured.evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length), 3);
  await featured.getByRole('button', { name: 'Preview Market entry brief' }).click();
  await page.getByRole('dialog', { name: 'Market entry brief' }).waitFor();
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await track.waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Browse all decks' }).click();
  await page.waitForURL('**/#example-decks');
  await page.getByRole('button', { name: 'Preview Operations scorecard' }).click();
  await page.getByRole('dialog', { name: 'Operations scorecard' }).waitFor();
});

async function atStep(page, index) {
  await page.waitForFunction(({ index, start }) => {
    const video = document.querySelector('#how-it-works video');
    const button = document.querySelectorAll('#how-it-works ol button')[index];
    return video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - start) < .15
      && button.getAttribute('aria-current') === 'step';
  }, { index, start: workflow[index].start });
}

test('paused workflow seeks all four chapters with keyboard and history navigation', async (t) => {
  const { page } = await openPage(t);
  await showHome(page, '#story-understand');
  await inView(page, 'story-understand');
  const rail = page.getByRole('list', { name: 'Workflow steps' });
  const understand = rail.getByRole('button', { name: /AI analyzes your content/ });
  const create = rail.getByRole('button', { name: /Make it yours/ });
  assert.equal(await rail.getByRole('button').count(), 4);
  await atStep(page, 1);
  await understand.focus();
  await page.keyboard.press('ArrowDown');
  assert.ok(await create.evaluate((link) => link === document.activeElement));
  await page.keyboard.press('Enter');
  await page.waitForURL('**/#story-create');
  await atStep(page, 2);
  await page.goBack();
  await page.waitForURL('**/#story-understand');
  await atStep(page, 1);
  await page.goForward();
  await page.waitForURL('**/#story-create');
  await atStep(page, 2);
  await create.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await atStep(page, 0);
  await page.keyboard.press('End');
  await page.keyboard.press('Space');
  await atStep(page, 3);
  assert.ok(await page.locator('#how-it-works video').evaluate(v => v.paused && v.loop && v.muted && v.playsInline));
});

test('workflow fetches on visibility, tracks playback and remembers manual pause offscreen', async (t) => {
  const { page, requests } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page);
  const video = page.locator('#how-it-works video');
  const reveal = () => video.evaluate(v => v.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const hide = () => page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  const paused = value => page.waitForFunction(value => document.querySelector('#how-it-works video').paused === value, value);
  const layoutSize = () => video.evaluate(v => [v.offsetWidth, v.offsetHeight]);
  const before = await layoutSize();
  assert.equal([...requests].some(url => url.includes('alpine-recovery')), false);
  await reveal();
  await paused(false);
  await page.waitForFunction(() => document.querySelector('#how-it-works video').currentTime > .1);
  assert.deepEqual(await layoutSize(), before);
  await video.evaluate((v, boundary) => { v.currentTime = boundary - .2; }, workflow[1].start);
  await page.locator('#how-it-works li:nth-child(2) button[aria-current="step"]').waitFor();
  await page.waitForFunction(() => Number(document.querySelector('#how-it-works ol').style.getPropertyValue('--progress')) > .01);
  assert.equal(new URL(page.url()).hash, '');
  await hide();
  await paused(true);
  await reveal();
  await paused(false);
  const pause = page.getByRole('button', { name: 'Pause video' });
  const bounds = await video.boundingBox();
  assert.ok((await pause.boundingBox()).y >= bounds.y + bounds.height);
  await pause.click();
  await paused(true);
  await hide();
  await page.waitForFunction(() => document.querySelector('#how-it-works video').getBoundingClientRect().top > innerHeight);
  await reveal();
  await page.getByRole('button', { name: /Make it yours/ }).click();
  await atStep(page, 2);
  assert.ok(await video.evaluate(v => v.paused));
  await page.getByRole('button', { name: 'Play video' }).press('Space');
  await paused(false);
  await video.evaluate(v => { v.currentTime = v.duration - .25; });
  await page.locator('#how-it-works li:first-child button[aria-current="step"]').waitFor();
});

test('data saving defers media until requested and a failed video leaves a usable workflow', async (t) => {
  const { page, requests } = await openPage(t, { reducedMotion: 'no-preference' });
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await page.route('**/alpine-recovery-*.mp4', route => route.abort(), { times: 1 });
  await showHome(page, '#how-it-works');
  await page.waitForFunction(() => document.querySelector('#how-it-works video')?.poster);
  assert.equal([...requests].some(url => /alpine-recovery-.*\.mp4$/.test(url)), false);
  await page.getByRole('button', { name: 'Play video' }).click();
  await page.getByText(/Video unavailable/).waitFor();
  const step = page.getByRole('button', { name: /Export and present/ });
  await step.click();
  assert.equal(await step.getAttribute('aria-current'), 'step');
  await page.getByRole('button', { name: 'Retry video' }).click();
  await page.waitForFunction(start => {
    const video = document.querySelector('#how-it-works video');
    return !video.paused && video.currentTime > start && video.readyState >= 2;
  }, workflow[3].start);
});

test('Lenis smooths and reverses wheel input; native keyboard, anchors and motion changes still work', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page);
  await page.waitForFunction(() => document.documentElement.classList.contains('lenis'));
  await page.mouse.move(700, 220);
  await page.mouse.wheel(0, 860);
  await page.waitForFunction(() => scrollY > 5 && scrollY < 830 && document.documentElement.classList.contains('lenis-smooth'));
  await page.waitForFunction(() => scrollY > 650);
  await page.mouse.move(12, 220);
  await page.mouse.wheel(0, -530);
  await page.waitForFunction(() => scrollY < 490 && document.documentElement.classList.contains('lenis-smooth'));
  await page.keyboard.press('Home');
  await page.waitForFunction(() => scrollY === 0);
  await page.mouse.wheel(0, 760);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'How it works' }).click();
  await page.waitForURL('**/#how-it-works');
  await inView(page, 'how-it-works');
  const workflowTop = await page.evaluate(() => scrollY);
  await page.mouse.move(700, 315);
  await page.mouse.wheel(0, 250);
  await page.waitForFunction(top => scrollY > top + 3 && scrollY < top + 240 &&
    document.documentElement.classList.contains('lenis-smooth'), workflowTop);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => !document.documentElement.classList.contains('lenis'));
  await page.waitForFunction(() => document.querySelector('#how-it-works video').paused);
  assert.equal(await page.locator('#how-it-works ol button').first().evaluate(node => getComputedStyle(node).transitionDuration), '0s');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => document.documentElement.classList.contains('lenis'));
  await page.locator('.forge-header').getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('lenis')), true);
  await page.setViewportSize({ width: 1024, height: 400 });
  const authLimit = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  assert.ok(authLimit > 0);
  await page.mouse.move(700, 275);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(limit => scrollY > 0 && scrollY < limit &&
    document.documentElement.classList.contains('lenis-smooth'), Math.min(authLimit, 300));
});

test('touch navigation, file formats, gallery and FAQ work at 390 px', async (t) => {
  const { page } = await openPage(t, { width: 390, height: 844, touch: true });
  await showHome(page);
  const toggle = page.getByRole('button', { name: 'Open menu' });
  const nav = page.getByRole('navigation', { name: 'Mobile' });
  await toggle.tap();
  await nav.waitFor();
  await page.keyboard.press('Escape');
  await nav.waitFor({ state: 'hidden' });
  assert.ok(await toggle.evaluate((button) => button === document.activeElement));
  await toggle.tap();
  await page.touchscreen.tap(14, 650);
  await nav.waitFor({ state: 'hidden' });
  await toggle.tap();
  await nav.getByRole('link', { name: 'Examples' }).tap();
  await page.waitForURL('**/#examples');
  await nav.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Preview Research findings' }).tap();
  await page.getByRole('dialog', { name: 'Research findings' }).waitFor();
  await page.getByRole('button', { name: 'Close preview' }).tap();
  await page.getByRole('contentinfo').getByRole('link', { name: 'Supported files' }).tap();
  await inView(page, 'supported-files');
  const files = page.getByRole('list', { name: 'All supported formats' });
  assert.match(await files.ariaSnapshot(), /Images: PNG, JPG, JPEG, WebP/);
  assert.ok(await files.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  const first = page.getByRole('button', { name: 'Which files can I upload?' });
  const question = page.getByRole('button', { name: 'Is the PowerPoint editable?' });
  assert.equal(await first.getAttribute('aria-expanded'), 'true');
  await question.tap();
  assert.equal(await first.getAttribute('aria-expanded'), 'false');
  assert.equal(await question.getAttribute('aria-expanded'), 'true');
  await page.getByRole('region', { name: 'Is the PowerPoint editable?' }).getByText(/native PowerPoint text boxes/).waitFor();
  await question.tap();
  assert.equal(await question.getAttribute('aria-expanded'), 'false');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Features' }).tap();
  await page.waitForURL('**/#features');
  await page.goBack();
  await page.waitForURL('**/#supported-files');
  await page.goForward();
  await page.waitForURL('**/#features');
  const rail = page.getByRole('list', { name: 'Workflow steps' });
  await rail.getByRole('button', { name: /Export and present/ }).tap();
  await page.waitForURL('**/#story-export');
  await atStep(page, 3);
  const video = page.locator('#how-it-works video');
  const box = await video.boundingBox();
  assert.ok(box.y + box.height < (await rail.boundingBox()).y);
  assert.ok(await video.evaluate(v => v.paused));
});

test('new compositions fit five widths plus a short desktop viewport', async (t) => {
  for (const [width, height] of [[1440, 900], [1024, 840], [768, 900], [390, 844], [320, 780], [1440, 620]]) {
    const { page } = await openPage(t, { width, height });
    await showHome(page, '#how-it-works');
    await inView(page, 'how-it-works');
    assert.deepEqual(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]), [width, width]);
    assert.equal(await page.getByRole('list', { name: 'All supported formats' }).getByRole('listitem').count(), 7);
  }
});

test('the seven formats stay readable without motion or interaction on desktop', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page, '#supported-files');
  await inView(page, 'supported-files');
  const shelf = page.getByRole('region', { name: 'Supported files' });
  assert.equal(await shelf.getByRole('button').count(), 0);
  const items = shelf.getByRole('listitem');
  const names = ['PDF', 'DOCX', 'XLSX', 'CSV', 'PPTX', 'TXT', 'Images'];
  const snapshot = await shelf.ariaSnapshot();
  for (const name of names) assert.ok(snapshot.includes(`${name}:`), name);
  const { width, height } = page.viewportSize();
  const boxes = await items.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
  assert.equal(boxes.length, names.length);
  assert.ok(boxes.every((box, i) => box.top === boxes[0].top && box.bottom < height &&
    box.left >= (boxes[i - 1]?.right ?? 0) && box.right <= width));
  assert.equal(await shelf.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await items.first().hover();
  assert.equal(await shelf.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
});

test('the live background and navigation survive fast and reverse scrolling', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page, '#signal-title');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const header = page.locator('.forge-nav');
  const initial = await header.boundingBox();
  assert.equal(await page.locator('.forge-scroll-meter').count(), 0);
  await page.locator('#supported-files').evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
  await page.locator('.forge-closing').evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
  await page.locator('.forge-axon-field[data-rendered]').waitFor();
  assert.deepEqual(await header.boundingBox(), initial);
  await page.locator('#features').evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
  await page.locator('#features').getByRole('heading', { name: 'Intelligent presentation planning.' }).waitFor();
  assert.equal(await page.locator('#features [role="tablist"], #features video').count(), 0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test('keyboard FAQ disclosure respects reduced motion and footer navigation needs no video', async (t) => {
  const { page, requests } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page, '#faq');
  const edit = page.getByRole('button', { name: 'Can I edit before export?' });
  await edit.focus();
  await page.keyboard.press('Enter');
  const answer = page.getByRole('region', { name: 'Can I edit before export?' });
  await answer.waitFor();
  const faq = page.getByRole('region', { name: 'Frequently asked questions' });
  assert.ok(await answer.evaluate(node => parseFloat(getComputedStyle(node).transitionDuration) > 0));
  await faq.evaluate(node => Promise.all(node.getAnimations({ subtree: true }).map(animation => animation.finished)));
  assert.ok(await edit.evaluate(node => node === document.activeElement));
  assert.equal(await edit.getAttribute('aria-controls'), await answer.getAttribute('id'));
  assert.ok(await answer.evaluate(node => node.clientHeight >= node.querySelector('p').offsetHeight));
  assert.equal(await page.locator('#faq button[aria-expanded="true"]').count(), 1);
  assert.equal([...requests].some((url) => /cobalt-flare-.*\.mp4$/.test(url)), false);
  assert.equal(await page.locator('.forge-closing footer').count(), 0);
  const footer = page.getByRole('contentinfo');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Space');
  await answer.waitFor({ state: 'hidden' });
  assert.equal(await faq.getByRole('region').count(), 0);
  assert.equal(await faq.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
  await footer.evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
  assert.equal(await footer.locator('video').count(), 0);
  const landscape = footer.locator('.forge-footer-photo');
  assert.equal(await landscape.getAttribute('loading'), 'lazy');
  assert.match(await landscape.evaluate(async image => {
    await image.decode();
    return image.currentSrc;
  }), /\/footer-meadow-[\w-]+\.webp$/);
  const panorama = await landscape.evaluate(image => {
    const photo = image.getBoundingClientRect();
    const frame = image.parentElement.getBoundingClientRect();
    return {
      ratio: photo.width / photo.height,
      visible: frame.height / photo.height,
      bottomGap: image.closest('footer').getBoundingClientRect().bottom - photo.bottom,
    };
  });
  assert.ok(Math.abs(panorama.ratio - 3) < .01 && Math.abs(panorama.visible - 1) < .01);
  assert.ok(Math.abs(panorama.bottomGap) < 1);
  assert.equal(await footer.evaluate(el => getComputedStyle(el).backgroundColor),
    await page.locator('.forge-closing').evaluate(el => getComputedStyle(el).backgroundColor));
  assert.equal(await footer.getByRole('link', { name: 'Create a presentation' }).getAttribute('href'), '/register');
  const backToTop = footer.getByRole('link', { name: 'Back to top' });
  const underline = backToTop.locator('.forge-nav-label');
  const duration = () => underline.evaluate(node => getComputedStyle(node, '::after').transitionDuration);
  assert.equal(await duration(), '0s');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await backToTop.hover();
  assert.equal(await duration(), '0.36s');
  const atScale = scale => page.waitForFunction(scale => new DOMMatrix(getComputedStyle(
    document.querySelector('.forge-footer-bottom .forge-nav-label'), '::after').transform).a === scale, scale);
  await atScale(1);
  await page.mouse.move(3, 3);
  await atScale(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await backToTop.focus();
  assert.ok(await backToTop.evaluate(el => el.matches(':focus-visible')));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => scrollY === 0);
});

test('a normal-motion visit keeps the gallery and closing actions available without WebGL', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === 'webgl' || kind === 'webgl2' ? null : getContext.call(this, kind, ...args);
    };
  });
  await showHome(page, '#signal-title');
  await page.locator('.forge-closing').evaluate((node) => node.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(({ name }) => /axonRenderer-.*\.js$/.test(name)));
  assert.equal(await page.locator('.forge-axon-field').getAttribute('data-rendered'), null);
  assert.ok(await page.locator('.forge-closing .forge-primary').isVisible());
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'How it works' }).click();
  await inView(page, 'how-it-works');
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Examples' }).click();
  await page.waitForURL('**/#examples');
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(({ name }) => /deckRibbonRenderer-.*\.js$/.test(name)));
  assert.equal(await page.locator('.forge-ribbon-track[data-ribbon]').count(), 0);
  await page.getByRole('button', { name: 'Preview Quarterly sales review' }).click();
  await page.getByRole('dialog', { name: 'Quarterly sales review' }).waitFor();
});

test('reduced motion and disabled WebGL keep the entire landing page usable', async (t) => {
  const { page, requests } = await openPage(t);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => { throw new Error('WebGL unavailable'); };
  });
  await showHome(page);
  const motion = await page.locator('.forge-hero-copy').evaluate((node) => getComputedStyle(node).animationName);
  assert.equal(motion, 'none');
  assert.equal(await page.locator('#features').evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  assert.equal(await page.locator('.forge-opener-stage, canvas[data-rendered], [data-ribbon="active"]').count(), 0);
  assert.equal([...requests].some((url) => /\/(?:axonRenderer|deckRibbonRenderer|landingScroll)-|cobalt-flare-.*\.mp4$/.test(url)), false);
  await page.getByRole('contentinfo').getByRole('link', { name: 'FAQ' }).click();
  await page.waitForURL('**/#faq');
  await page.getByRole('heading', { name: 'Frequently asked questions' }).waitFor();
});

test('the appearance button toggles directly and a rapid reversal preserves the CTA palette', async (t) => {
  const { page } = await openPage(t, { reducedMotion: 'no-preference' });
  await showHome(page);
  const appearance = page.locator('button.forge-nav-appearance');
  assert.equal(await page.locator('.forge-header select').count(), 0);
  await page.waitForFunction(() => document.querySelector('.forge-header').getAnimations({ subtree: true }).length === 0);
  const colors = () => page.locator('.forge-nav .forge-primary').evaluate(el => {
    const style = getComputedStyle(el);
    return [style.color, style.backgroundColor];
  });
  const light = await colors();
  await appearance.evaluate(button => { button.click(); button.click(); });
  assert.equal(await appearance.getAttribute('aria-label'), 'Switch to dark mode');
  await appearance.click();
  await page.waitForFunction(() => document.getAnimations().some(animation =>
    animation.animationName === 'forge-theme-reveal' && animation.playState === 'running'));
  const dark = await colors();
  assert.notDeepEqual(dark, light);
  await appearance.click();
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-forge-reveal'));
  assert.deepEqual(await colors(), light);
  assert.equal(await appearance.getAttribute('aria-label'), 'Switch to dark mode');
  await page.evaluate(() => { document.startViewTransition = undefined; });
  await appearance.focus();
  await page.keyboard.press('Space');
  assert.deepEqual(await colors(), dark);
  await page.reload();
  assert.equal(await appearance.getAttribute('aria-label'), 'Switch to light mode');
});

test('appearance follows the selected mode across routes while only the gallery artwork adapts', async (t) => {
  const { page } = await openPage(t, { signedIn: true });
  await page.emulateMedia({ colorScheme: 'dark' });
  await showHome(page);
  const surface = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const gallerySurface = () => page.locator('.forge-deck-card').first().evaluate(el => getComputedStyle(el).backgroundColor);
  const featureSurface = () => page.locator('.forge-feature-ice').evaluate(el => getComputedStyle(el).backgroundColor);
  const sample = () => page.locator('.forge-slide').first().innerHTML();
  const galleryArtwork = () => page.locator('.forge-slide').first().evaluate(el => getComputedStyle(el).filter);
  const original = await sample();
  assert.equal(await surface(), 'rgb(255, 255, 255)');
  const lightPaper = await featureSurface();
  assert.equal(await gallerySurface(), lightPaper);
  assert.equal(await galleryArtwork(), 'none');
  const appearance = page.locator('button.forge-nav-appearance');
  const slide = () => page.locator('.showcase-slide img').evaluate(async image => {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return [getComputedStyle(image).filter, image.currentSrc, canvas.toDataURL()];
  });
  const originalSlide = await slide();
  await page.evaluate(() => localStorage.setItem('slideforge.dashboard.theme', 'system'));
  await page.reload();
  await appearance.waitFor();
  assert.equal(await surface(), 'rgb(13, 13, 13)');
  assert.equal(await gallerySurface(), await featureSurface());
  assert.notEqual(await gallerySurface(), lightPaper);
  assert.equal(await galleryArtwork(), 'invert(1)');
  assert.equal(await appearance.getAttribute('aria-label'), 'Switch to light mode');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)');
  assert.equal(await gallerySurface(), lightPaper);
  assert.equal(await galleryArtwork(), 'none');
  await appearance.click();
  assert.equal(await surface(), 'rgb(13, 13, 13)');
  assert.deepEqual(await slide(), originalSlide);
  assert.equal(await sample(), original);
  await page.locator('.forge-hero .forge-primary').click();
  await page.locator('[data-dashboard="dark"]').waitFor();
  await page.getByRole('button', { name: 'Light mode' }).click();
  await page.goto(base + '/projects/sample-project');
  await page.getByRole('heading', { name: 'Quarterly review project' }).waitFor();
  assert.equal(await surface(), 'rgb(255, 255, 255)');
});

test('the dashboard sidebar reflows the workspace and restores focus when the mobile drawer closes', async (t) => {
  const { page } = await openPage(t, { signedIn: true, reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('slideforge.dashboard.navigation', 'collapsed'));
  await page.goto(`${base}/dashboard`);
  const sidebar = page.getByRole('complementary', { name: 'Workspace navigation' });
  const toggle = sidebar.getByRole('button', { name: 'Expand sidebar' });
  await toggle.waitFor();
  const workspace = page.locator('.db-workspace');
  const left = (await workspace.boundingBox()).x;
  await toggle.hover();
  const pin = sidebar.getByRole('button', { name: 'Pin sidebar open' });
  await pin.waitFor();
  const widths = await workspace.evaluate((element) => {
    const root = element.parentElement;
    const animation = root.getAnimations().find((item) => item.transitionProperty === 'grid-template-columns');
    if (!animation) return null;
    animation.pause();
    animation.currentTime = 150;
    const workspace = element.getBoundingClientRect().left;
    const sidebar = root.querySelector('.db-sidebar').getBoundingClientRect().right;
    animation.finish();
    return { workspace, sidebar };
  });
  assert.ok(widths && widths.workspace > left && widths.workspace < (await workspace.boundingBox()).x);
  assert.equal(widths.workspace, widths.sidebar);
  assert.equal(await page.evaluate(() => localStorage.getItem('slideforge.dashboard.navigation')), 'collapsed');
  await page.keyboard.press('Escape');
  await toggle.waitFor();
  await page.waitForFunction((x) => document.querySelector('.db-workspace').getBoundingClientRect().left === x, left);
  await toggle.press('Enter');
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('slideforge.dashboard.navigation')), 'expanded');

  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole('button', { name: 'Open navigation' });
  const drawer = page.getByRole('dialog', { name: 'SlideForge' });
  await trigger.press('Enter');
  await drawer.waitFor();
  assert.equal(await drawer.evaluate(el => getComputedStyle(el).animationName), 'db-drawer-in');
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate(el => document.activeElement === el));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await trigger.press('Enter');
  assert.equal(await drawer.evaluate(el => getComputedStyle(el).animationName), 'none');
  await drawer.getByRole('button', { name: 'Projects', exact: true }).click();
  await drawer.waitFor({ state: 'hidden' });
  assert.ok(await page.getByRole('main').evaluate(el => document.activeElement === el));
});

test('dashboard search, project loading, and file selection keep their existing behavior', async (t) => {
  const { page } = await openPage(t, { signedIn: true });
  let release;
  const delay = new Promise(resolve => { release = resolve; });
  await page.route('**/api/projects', async (route) => { await delay; await route.fallback(); });
  await page.goto(`${base}/dashboard`);
  try {
    const loading = page.getByRole('status').filter({ hasText: 'Loading projects' });
    await loading.waitFor();
    assert.equal(await loading.locator('.db-skeleton').count(), 9);
  } finally {
    release();
  }

  const project = page.getByRole('link', { name: 'Open Quarterly review project' });
  await project.waitFor();
  const search = page.getByRole('searchbox', { name: 'Search projects and presentations' });
  await page.keyboard.press('Control+k');
  assert.ok(await search.evaluate(el => el === document.activeElement));
  await search.fill('nothing matches');
  await page.getByText('No matching projects').waitFor();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await project.waitFor();
  await page.getByRole('combobox', { name: 'Projects status' }).selectOption('archived');
  await page.getByText('No archived projects').waitFor();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await project.waitFor();

  const upload = page.getByRole('button', { name: 'Upload source files' });
  const files = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['Source content'], 'Review notes.txt', { type: 'text/plain' }));
    return transfer;
  });
  await upload.dispatchEvent('drop', { dataTransfer: files });
  const dialog = page.getByRole('dialog', { name: 'New presentation' });
  await dialog.getByRole('list', { name: 'Selected files' }).getByText('Review notes.txt').waitFor();
  assert.equal(await dialog.getByLabel('Project name').inputValue(), 'Review notes');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'invalid.exe', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
  await dialog.getByRole('alert').filter({ hasText: 'not a supported format' }).waitFor();
});

test('dashboard theme gallery preserves browsing, preview focus and theme selection', async (t) => {
  const { page } = await openPage(t, { signedIn: true });
  await page.goto(`${base}/dashboard`);
  await page.getByRole('link', { name: 'View all themes' }).click();
  await page.waitForURL('**/dashboard/themes');
  await page.getByText('14 themes found', { exact: true }).waitFor();
  const gallery = page.getByRole('region', { name: 'Theme gallery' });
  assert.equal(await gallery.getByRole('article').count(), 14);
  await gallery.getByRole('combobox', { name: 'Collection' }).selectOption('Standard');
  await gallery.getByText('3 themes found', { exact: true }).waitFor();
  const preview = gallery.getByRole('button', { name: 'Preview Minimal' });
  await preview.click();
  const dialog = page.getByRole('dialog', { name: 'Minimal' });
  const stage = dialog.getByLabel('Slide viewer. Use the arrow keys to change slides.');
  await stage.press('ArrowRight');
  await dialog.getByRole('status').getByText('Text layout').waitFor();
  await dialog.getByRole('button', { name: 'Slide 4: Image layout' }).click();
  await dialog.getByRole('status').getByText('Image layout').waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await preview.evaluate(node => node === document.activeElement));
  await preview.press('Enter');
  await dialog.getByRole('button', { name: 'Use this theme' }).click();
  const creation = page.getByRole('dialog', { name: 'New presentation' });
  await creation.getByText('Minimal', { exact: true }).waitFor();
  await creation.getByRole('button', { name: 'Cancel' }).click();
  assert.ok(await dialog.getByRole('button', { name: 'Use this theme' }).evaluate(node => node === document.activeElement));
});

test('authenticated CTAs and direct product pages do not load any landing assets', async (t) => {
  const signed = await openPage(t, { signedIn: true });
  await showHome(signed.page);
  const cta = signed.page.locator('.forge-hero').getByRole('link', { name: 'Create a presentation' });
  await signed.page.getByRole('contentinfo').getByRole('link', { name: 'Dashboard' }).waitFor();
  assert.equal(await cta.getAttribute('href'), '/dashboard');
  await cta.click();
  await signed.page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
  assert.equal(await signed.page.locator('.forge-landing').count(), 0);
  for (const [path, title] of [
    ['/dashboard', 'Projects'], ['/projects/sample-project', 'Quarterly review project'], [`/presentations/${deckId}`, null],
  ]) {
    const { page, requests } = await openPage(t, { signedIn: true });
    await page.goto(base + path);
    if (title) await page.getByRole('heading', { name: title, exact: true }).waitFor();
    else await page.getByRole('region', { name: 'Live slide preview' }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok([...requests].some((url) => /\/geist-latin-[\w-]+\.woff2$/.test(url)), `Shared interface font: ${path}`);
    assert.equal([...requests].some((url) => landingAsset.test(url) || oldAsset.test(url)), false, path);
  }
});
