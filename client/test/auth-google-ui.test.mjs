import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { before, test } from 'node:test';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { startGoogleFixture } from '../../server/test/google-oauth-fixture.mjs';

const password = 'local-browser-fixture';
const output = process.env.SLIDEFORGE_AUTH_D1_REVIEW && resolve(process.env.SLIDEFORGE_AUTH_D1_REVIEW);
let google, browser, base, clientNumber = 0;
before(async (t) => {
  const availability = createServer().listen(0, '127.0.0.1');
  await once(availability, 'listening');
  const { port } = availability.address();
  await new Promise((done) => availability.close(done));
  base = `http://127.0.0.1:${port}`;
  google = await startGoogleFixture(t, { secure: false, publicOrigin: base });
  const site = await preview({ preview: { host: '127.0.0.1', port, strictPort: true,
    proxy: { '/api': { target: google.apiOrigin, changeOrigin: true } } }, logLevel: 'error' });
  t.after(() => site.close());
  browser = await chromium.launch();
  t.after(() => browser.close());
  if (output) await mkdir(output, { recursive: true });
});

const button = (root, name) => root.getByRole('button', { name, exact: true });
const continueGoogle = (root) => button(root, 'Continue with Google');
const alert = (page, text) => page.getByRole('alert').filter({ hasText: text }).waitFor();
const workspace = (page) => button(page, 'Account').waitFor();
const openAccount = (page) => button(page, 'Account').click();

async function openPage(t, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ baseURL: base, viewport, reducedMotion: 'reduce',
    extraHTTPHeaders: { 'X-Forwarded-For': `198.51.100.${++clientNumber}` } });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  t.after(() => assert.deepEqual(pageErrors, []));
  return page;
}

async function shot(page, name) {
  if (!output) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(output, `${name}.png`), animations: 'disabled' });
}

async function register(page, email = `local-${randomUUID()}@example.test`, name = 'Alex Riley') {
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Create account').click();
  await workspace(page);
  return email;
}

async function signout(page) {
  await openAccount(page);
  await button(page, 'Sign out').click();
  await page.waitForURL(`${base}/`);
}

async function provider(page, { identity, outcome, prepare } = {}) {
  await page.route('https://accounts.google.com/o/oauth2/v2/auth?*', async (route) => {
    const url = new URL(route.request().url());
    assert.equal(url.searchParams.get('redirect_uri'), google.callbackUri);
    const callback = new URL(google.callbackUri);
    callback.searchParams.set('state', url.searchParams.get('state'));
    if (outcome === 'cancelled') callback.searchParams.set('error', 'access_denied');
    else {
      const { code } = google.issue({ url }, identity, outcome === 'failure'
        ? { beforeExchange() { throw new Error('Controlled provider unavailable'); } } : {});
      callback.searchParams.set('code', code);
    }
    if (prepare) await prepare(url);
    await route.fulfill({ status: 303, headers: { location: callback.href } });
  });
}

async function startConnection(page) {
  await openAccount(page);
  await button(page, 'Google connection').click();
  const settings = page.getByRole('dialog', { name: 'Google connection' });
  await settings.getByText('Not connected', { exact: true }).waitFor();
  return settings;
}

async function pendingConnection(page, email) {
  await provider(page, { identity: { email } });
  const settings = await startConnection(page);
  await button(settings, 'Connect Google').click();
  await settings.getByText('Confirm Google connection', { exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.has('googleLink'), false);
  return settings;
}

test('login and registration fit desktop, tablet and mobile; Google is reachable by keyboard', async (t) => {
  const views = [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'tablet', width: 820, height: 1180 },
    { name: 'mobile', width: 390, height: 844 },
  ];
  for (const { name, ...viewport } of views) {
    const page = await openPage(t, viewport);
    for (const auth of ['login', 'register']) {
      await page.goto(`/${auth}`);
      const control = continueGoogle(page);
      await control.waitFor();
      assert.equal(await control.isEnabled(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      const bounds = await control.boundingBox();
      assert.ok(bounds.width >= 250 && bounds.height >= 44);
      assert.equal(await control.locator('img').evaluate((node) => node.naturalWidth > 0), true);
      if (name === 'desktop' || name === 'mobile' && auth === 'register' || name === 'tablet' && auth === 'login') {
        await shot(page, `${auth}-${name}`);
      }
      await page.getByRole('link', { name: 'Back to site' }).focus();
      await page.keyboard.press('Tab');
      assert.equal(await control.evaluate((node) => node === document.activeElement), true);
      await page.keyboard.press('Tab');
      assert.equal(await page.getByLabel(auth === 'login' ? 'Email' : 'Name', { exact: true })
        .evaluate((node) => node === document.activeElement), true);
    }
  }
});

test('availability hides disabled controls while leaving password registration, login and logout usable', async (t) => {
  const page = await openPage(t);
  await page.route('**/api/auth/capabilities', (route) =>
    route.fulfill({ json: { success: true, data: { googleLogin: true, googleRegistration: false } } }));
  const registrationAvailability = page.waitForResponse((res) => res.url().includes('/auth/capabilities'));
  await page.goto('/register');
  await registrationAvailability;
  assert.equal(await continueGoogle(page).count(), 0);
  await page.goto('/login');
  await continueGoogle(page).waitFor();
  await page.unroute('**/api/auth/capabilities');
  await page.route('**/api/auth/capabilities', (route) =>
    route.fulfill({ json: { success: true, data: { googleLogin: false, googleRegistration: false } } }));
  const email = await register(page);
  await openAccount(page);
  assert.equal(await button(page, 'Google connection').count(), 0);
  await button(page, 'Sign out').click();
  await page.waitForURL(`${base}/`);
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign in').click();
  await workspace(page);
  assert.equal((await (await page.request.get('/api/auth/me')).json()).data.user.email, email);
});

test('registration and returning login round-trip through the real API and preserve a project destination', async (t) => {
  const page = await openPage(t);
  const email = `${randomUUID()}@gmail.com`;
  const photo = 'https://lh3.googleusercontent.com/a/stage-d1-fixture';
  let handledImage = false;
  await page.route('https://lh3.googleusercontent.com/a/stage-d1-fixture', (route) => {
    assert.equal(route.request().headers().referer, undefined);
    handledImage = true;
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body:
      '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><rect width="30" height="30" fill="#79c4a8"/></svg>' });
  });
  const sub = randomUUID();
  await provider(page, { identity: { sub, email, name: 'Google Review', picture: photo } });
  await page.goto('/register');
  const start = page.waitForRequest((req) => req.url().endsWith('/auth/google/start'));
  await continueGoogle(page).click();
  assert.deepEqual((await start).postDataJSON(), { intent: 'register', returnTo: '/dashboard' });
  await workspace(page);
  const avatar = button(page, 'Account').locator('.studio-avatar img');
  await avatar.waitFor();
  assert.equal(await avatar.getAttribute('referrerpolicy'), 'no-referrer');
  await avatar.evaluate((node) => node.decode());
  const avatarWidth = (await avatar.locator('..').boundingBox()).width;
  assert.ok(handledImage);
  const user = await google.User.findOne({ email }).lean();
  const projectResponse = await page.request.post('/api/projects', { data: { name: 'OAuth return destination' } });
  assert.equal(projectResponse.status(), 201);
  const project = (await projectResponse.json()).data.project;
  await signout(page);

  await page.goto(`/projects/${project._id}?review=1`);
  await page.waitForURL(`${base}/login`);
  const authorize = 'https://accounts.google.com/o/oauth2/v2/auth?*';
  await page.unroute(authorize);
  await provider(page, { outcome: 'cancelled' });
  await continueGoogle(page).click();
  await page.getByRole('status').filter({ hasText: 'Google sign-in was cancelled' }).waitFor();
  await page.waitForURL(`${base}/login`);
  await page.unroute(authorize);
  await provider(page, { identity: { sub, email, name: 'Google Review', picture: photo } });
  await page.route('**/api/auth/capabilities', (route) =>
    route.fulfill({ json: { success: true, data: { googleLogin: true, googleRegistration: false } } }));

  const loginStart = page.waitForRequest((req) => req.url().endsWith('/auth/google/start'));
  await continueGoogle(page).click();
  assert.deepEqual((await loginStart).postDataJSON(), { intent: 'login', returnTo: `/projects/${project._id}` });
  await page.waitForURL(`${base}/projects/${project._id}`);
  await workspace(page);
  const me = await (await page.request.get('/api/auth/me')).json();
  assert.equal(me.data.user.id, String(user._id));
  const stored = await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]);
  assert.ok(!JSON.stringify(stored).includes('google'));

  await page.unroute('https://lh3.googleusercontent.com/a/stage-d1-fixture');
  await page.route('https://lh3.googleusercontent.com/a/stage-d1-fixture', (route) => route.abort());
  await page.reload();
  await button(page, 'Account').locator('.studio-avatar').getByText('GR', { exact: true }).waitFor();
  assert.equal((await button(page, 'Account').locator('.studio-avatar').boundingBox()).width, avatarWidth);
});

test('pending actions block duplicates; startup errors, cancellation, collisions and expiry are readable', async (t) => {
  const page = await openPage(t);
  await page.goto('/register');
  let reached, release;
  const intercepted = new Promise((done) => { reached = done; });
  const unblock = new Promise((done) => { release = done; });
  let calls = 0;
  await page.route('**/api/auth/google/start', async (route) => {
    calls += 1;
    reached();
    await unblock;
    await route.fulfill({ status: 503, json: { success: false, error: { message: 'Controlled outage' } } });
  });
  await continueGoogle(page).click();
  await intercepted;
  try {
    assert.equal(await continueGoogle(page).isDisabled(), true);
    assert.equal(await button(page, 'Create account').isDisabled(), true);
    assert.equal(await page.getByLabel('Email', { exact: true }).isDisabled(), true);
    await page.keyboard.press('Enter');
  } finally {
    release();
  }
  await alert(page, 'temporarily unavailable');
  assert.equal(calls, 1);
  assert.equal(await button(page, 'Create account').isEnabled(), true);
  await page.unroute('**/api/auth/google/start');

  await provider(page, { outcome: 'cancelled' });
  await continueGoogle(page).click();
  await page.getByRole('status').filter({ hasText: 'Google sign-in was cancelled' }).waitFor();
  assert.equal(page.url(), `${base}/register`);
  await page.unroute('https://accounts.google.com/o/oauth2/v2/auth?*');
  await provider(page, { outcome: 'failure' });
  await continueGoogle(page).click();
  await alert(page, 'Google sign-in is temporarily unavailable');
  assert.equal(page.url(), `${base}/register`);

  await page.goto('/login?foo=keep&google=invalid#top');
  await alert(page, 'expired or could not be verified');
  assert.equal(page.url(), `${base}/login?foo=keep#top`);
  await page.goto('/register?google=registration_disabled');
  await alert(page, 'New Google registrations are paused');
  assert.equal(page.url(), `${base}/register`);

  const email = await register(page, `${randomUUID()}@gmail.com`);
  await signout(page);
  await page.goto('/register');
  await page.unroute('https://accounts.google.com/o/oauth2/v2/auth?*');
  await provider(page, { identity: { email } });
  await continueGoogle(page).click();
  await alert(page, 'already uses this email');
  assert.equal(page.url(), `${base}/register`);
});

test('account settings and linking are keyboard-accessible and use the exact pending ETag and verified email', async (t) => {
  const page = await openPage(t);
  const email = await register(page, 'alex.riley@example.test');
  const settings = await startConnection(page);
  await shot(page, 'account-google-settings');
  assert.equal(await button(settings, 'Close').evaluate((node) => node === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await button(settings, 'Connect Google').evaluate((node) => node === document.activeElement), true);
  await page.keyboard.press('Escape');
  await settings.waitFor({ state: 'hidden' });
  assert.equal(await button(page, 'Account').evaluate((node) => node === document.activeElement), true);

  const statusResponse = page.waitForResponse((res) => res.url().endsWith('/google/link/status') && res.headers().etag?.length === 45);
  const dialog = await pendingConnection(page, email);
  assert.equal(await dialog.getByText(email, { exact: true }).isVisible(), true);
  await shot(page, 'linking-confirmation');
  assert.equal(await button(dialog, 'Confirm connection').isDisabled(), true);
  await dialog.getByLabel('Current SlideForge password').fill(password);
  const sent = page.waitForRequest((req) => req.url().endsWith('/google/link/confirm'));
  await button(dialog, 'Confirm connection').click();
  assert.equal((await sent).headers()['if-match'], (await statusResponse).headers().etag);
  assert.deepEqual((await sent).postDataJSON(), { confirmed: true, password });
  await dialog.getByText('Connected', { exact: true }).waitFor();
  await shot(page, 'account-google-connected');
  const me = await (await page.request.get('/api/auth/me')).json();
  assert.equal(me.data.user.email, email);
  assert.equal(me.data.user.google, undefined);
});

test('on mobile, expired confirmations can restart and logout 503 can be retried', async (t) => {
  const page = await openPage(t, { width: 390, height: 844 });
  const email = await register(page, 'mobile.review@example.test');
  const dialog = await pendingConnection(page, email);
  await shot(page, 'linking-confirmation-mobile');
  const cookies = await page.context().cookies();
  const binding = cookies.find(({ name }) => name.endsWith('slideforge_google_flow')).value;
  const _id = createHash('sha256').update(binding).digest('base64url');
  await google.Attempt.updateOne({ _id }, { $set: { expiresAt: new Date(Date.now() - 1_000) } });
  await dialog.getByLabel('Current SlideForge password').fill(password);
  await button(dialog, 'Confirm connection').click();
  await alert(dialog, 'confirmation is no longer available');
  await button(dialog, 'Connect Google').waitFor();
  await button(dialog, 'Close').click();

  await page.route('**/api/auth/logout', (route) => route.fulfill({
    status: 503, json: { success: false, error: { message: 'Controlled revocation failure' } },
  }), { times: 1 });
  await openAccount(page);
  await button(page, 'Sign out').click();
  await alert(page, 'You are still signed in');
  assert.equal(page.url(), `${base}/dashboard`);
  assert.equal((await page.request.get('/api/auth/me')).status(), 200);
  await button(page, 'Retry sign out').click();
  await page.waitForURL(`${base}/`);
  assert.equal((await page.request.get('/api/auth/me')).status(), 401);
});

test('a lost session returns to login without carrying the linking confirmation URL forward', async (t) => {
  const page = await openPage(t);
  await page.goto('/dashboard?googleLink=pending');
  await alert(page, 'Your SlideForge session ended');
  assert.equal(page.url(), `${base}/login`);
  assert.equal(await page.getByRole('dialog').count(), 0);
});

test('a newer password session revokes pending confirmation without signing out the older browser', async (t) => {
  const page = await openPage(t, { width: 820, height: 1180 });
  const email = await register(page);
  const dialog = await pendingConnection(page, email);
  const response = await google.request('/login', { method: 'POST', body: { email, password } });
  assert.equal(response.status, 200);
  await dialog.getByLabel('Current SlideForge password').fill(password);
  await button(dialog, 'Confirm connection').click();
  await alert(dialog, 'Sign in again with your current SlideForge password');
  await dialog.getByText('Not connected', { exact: true }).waitFor();
  assert.equal(await button(dialog, 'Connect Google').count(), 0);
  assert.equal((await page.request.get('/api/auth/me')).status(), 200);
});
