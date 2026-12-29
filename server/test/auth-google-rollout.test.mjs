import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { clientId, clientSecret, sessionCookie, startGoogleFixture } from './google-oauth-fixture.mjs';

function boot(script, settings = {}) {
  const clean = {
    NODE_ENV: 'test', AI_PROVIDER: 'mock', LOG_LEVEL: 'error',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/auth_fixture', UPLOAD_STORAGE_PATH: process.cwd(),
    CORS_ORIGIN: 'http://localhost:5173', JWT_SECRET: 'slideforge-auth-fixtures-do-not-use-in-production',
    GOOGLE_OAUTH_ENABLED: '', GOOGLE_OAUTH_ALLOW_NEW_USERS: '', GOOGLE_OAUTH_CLIENT_ID: '',
    GOOGLE_OAUTH_CLIENT_SECRET: '', GOOGLE_OAUTH_REDIRECT_URI: '',
  };
  return spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', timeout: 15_000, cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, ...clean, ...settings },
  });
}

test('Google auth defaults off and disabled routes do not depend on MongoDB', () => {
  const child = boot(`
    import assert from 'node:assert/strict';
    import { once } from 'node:events';
    import env from './src/config/env.js';
    import app from './src/app.js';
    assert.equal(env.googleOAuth.enabled, false);
    assert.equal(env.googleOAuth.allowNewUsers, false);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const base = 'http://127.0.0.1:' + server.address().port;
      const start = await fetch(base + '/api/auth/google/start', { method: 'POST' });
      const callback = await fetch(base + '/api/auth/google/callback', { redirect: 'manual' });
      assert.equal(start.status, 404);
      assert.equal(callback.status, 404);
      const link = await fetch(base + '/api/auth/google/link/start', { method: 'POST' });
      const status = await fetch(base + '/api/auth/google/link/status');
      const confirm = await fetch(base + '/api/auth/google/link/confirm', { method: 'POST' });
      assert.deepEqual([link.status, status.status, confirm.status], [404, 404, 404]);
      const caps = await fetch(base + '/api/auth/capabilities');
      assert.deepEqual((await caps.json()).data, { googleLogin: false, googleRegistration: false });
      assert.equal(start.headers.getSetCookie().length, 0);
      assert.equal(callback.headers.getSetCookie().length, 0);
    } finally {
      server.close();
    }
  `);
  assert.equal(child.status, 0, child.stderr || child.error?.message);
});

test('OAuth config rejects unsafe or mismatched callback URLs and absent credentials without disclosing secrets', () => {
  const valid = {
    GOOGLE_OAUTH_ENABLED: 'true', GOOGLE_OAUTH_CLIENT_ID: clientId, GOOGLE_OAUTH_CLIENT_SECRET: clientSecret,
    GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:5173/api/auth/google/callback',
  };
  const load = "await import('./src/config/env.js')";
  const disabled = boot(load, { ...valid, GOOGLE_OAUTH_ENABLED: 'false',
    GOOGLE_OAUTH_REDIRECT_URI: 'a stale callback setting' });
  assert.equal(disabled.status, 0, disabled.stderr || disabled.error?.message);
  for (const [override, expected] of [
    [{ GOOGLE_OAUTH_CLIENT_SECRET: '' }, /Google OAuth requires/],
    [{ GOOGLE_OAUTH_ALLOW_NEW_USERS: 'yes' }, /must be true or false/],
    [{ GOOGLE_OAUTH_CLIENT_ID: 'other-client' }, /must be a Google OAuth web client ID/],
    [{ GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:5173/api/auth/google/callback/' }, /exact/],
    [{ GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:5173/api/auth/google/callback?code=example' }, /exact/],
    [{ GOOGLE_OAUTH_REDIRECT_URI: 'http://127.0.0.1:5173/api/auth/google/callback' }, /configured CORS_ORIGIN/],
    [{ GOOGLE_OAUTH_REDIRECT_URI: 'http://slides.example.test/api/auth/google/callback',
      CORS_ORIGIN: 'http://slides.example.test' }, /HTTPS except local loopback/],
    [{ NODE_ENV: 'production', AI_PROVIDER: 'openai' }, /HTTPS in production/],
  ]) {
    const child = boot(load, { ...valid, ...override });
    assert.equal(child.status, 1, child.stderr || child.error?.message);
    assert.match(child.stderr, expected);
    assert.ok(!child.stderr.includes(clientSecret));
  }
  const prod = boot(load, { ...valid, NODE_ENV: 'production', AI_PROVIDER: 'openai',
    GOOGLE_OAUTH_REDIRECT_URI: 'https://slides.example.test/api/auth/google/callback',
    CORS_ORIGIN: 'https://slides.example.test' });
  assert.equal(prod.status, 0, prod.stderr || prod.error?.message);
});

test('enrollment can be paused independently; local HTTP login and legacy password sessions still work', async (t) => {
  const api = await startGoogleFixture(t, { allowNewUsers: false, secure: false });
  assert.deepEqual((await api.request('/capabilities')).data.data, { googleLogin: true, googleRegistration: false });
  const subject = randomUUID();
  const now = new Date();
  const google = await api.User.create({ name: 'Returning user', email: `${randomUUID()}@gmail.com`,
    google: { sub: subject, linkedAt: now, emailVerifiedAt: now } });
  const disallowed = await api.request('/google/start', { method: 'POST', origin: api.publicOrigin,
    body: { intent: 'register' } });
  assert.equal(disallowed.status, 403);
  assert.equal(disallowed.headers.getSetCookie().length, 0);

  const flow = await api.begin('login');
  assert.match(flow.res.headers.getSetCookie()[0], /^slideforge_google_flow=.*; .*HttpOnly; SameSite=Lax$/i);
  assert.doesNotMatch(flow.res.headers.getSetCookie()[0], /; Secure/i);
  const result = await api.finish(flow, api.issue(flow, { sub: subject, email: google.email }).code);
  assert.equal(result.status, 303);
  assert.equal(result.headers.get('Location'), '/dashboard');
  const me = await api.request('/me', { cookie: api.cookieFrom(result, sessionCookie) });
  assert.equal(me.data.data.user.id, google.id);

  const credentials = { email: `${randomUUID()}@example.test`, password: 'local password fixture' };
  const passwordAccount = await api.request('/register', { method: 'POST', body: { ...credentials, name: 'Password account' } });
  assert.equal(passwordAccount.status, 201);
  const passwordLogin = await api.request('/login', { method: 'POST', body: credentials });
  assert.equal(passwordLogin.status, 200);
  const session = api.cookieFrom(passwordLogin, sessionCookie);
  assert.equal((await api.request('/me', { cookie: session })).data.data.user.id, passwordAccount.data.data.user.id);
  const logout = await api.request('/logout', { method: 'POST', cookie: session });
  assert.equal(logout.status, 200);
  assert.ok(logout.headers.getSetCookie()[0].includes('1970'));
  assert.equal((await api.request('/me')).status, 401);
});
