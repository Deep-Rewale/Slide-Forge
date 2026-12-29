import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { clientId, clientSecret, sessionCookie, startGoogleFixture } from './google-oauth-fixture.mjs';

let api;
before(async (t) => { api = await startGoogleFixture(t); });

const pathFor = (reason, intent = 'register') => `/${intent === 'register' ? 'register' : 'login'}?google=${reason}`;
function redirected(res, location, session = false) {
  assert.equal(res.status, 303, res.text);
  assert.equal(res.headers.get('Location'), location);
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(Boolean(api.cookieFrom(res, sessionCookie)), session);
}
const digest = (value) => createHash('sha256').update(value).digest('base64url');

test('registration uses Google code, nonce, S256 and the existing private session contract', async () => {
  const project = '/projects/507f1f77bcf86cd799439011';
  const flow = await api.begin('register', { returnTo: project, headers: { Host: 'untrusted.example' } });
  assert.equal(flow.url.origin, 'https://accounts.google.com');
  assert.equal(flow.url.pathname, '/o/oauth2/v2/auth');
  const params = flow.url.searchParams;
  assert.equal(params.get('scope'), 'openid email profile');
  assert.equal(params.get('client_id'), clientId);
  assert.equal(params.get('response_type'), 'code');
  assert.equal(params.get('access_type'), 'online');
  assert.equal(params.get('redirect_uri'), api.callbackUri);
  assert.equal(params.get('code_challenge_method'), 'S256');
  const attempt = await api.Attempt.findById(digest(flow.cookie.split('=')[1])).lean();
  assert.equal(digest(attempt.codeVerifier), params.get('code_challenge'));
  assert.equal(attempt.stateDigest, digest(params.get('state')));
  assert.equal(attempt.nonceDigest, digest(params.get('nonce')));
  assert.equal(new Set([params.get('state'), params.get('nonce'), attempt.codeVerifier, flow.cookie.split('=')[1]]).size, 4);
  assert.match(flow.res.headers.getSetCookie()[0], /^__Host-slideforge_google_flow=.*; Max-Age=600; Path=\/; .*HttpOnly; Secure; SameSite=Lax$/i);
  assert.doesNotMatch(flow.res.text, new RegExp(`${clientSecret}|${attempt.codeVerifier}|${flow.cookie.split('=')[1]}`));

  const picture = 'https://lh3.googleusercontent.com/a/profile-photo';
  const { code, identity } = api.issue(flow, { email: '  Google.User@GMAIL.COM ', name: '  Google User  ', picture });
  const result = await api.finish(flow, code);
  redirected(result, project, true);
  assert.match(result.headers.getSetCookie()[0], /Path=\/; .*HttpOnly; Secure; SameSite=Lax/i);
  for (const value of [clientSecret, code, identity.sub, 'private-fixture-access-token', 'unexpected-fixture-refresh-token']) {
    assert.ok(!result.text.includes(value));
    assert.ok(!result.headers.get('Location').includes(value));
  }
  const user = await api.User.findOne({ 'google.sub': identity.sub }).select('+google +passwordHash').lean();
  assert.equal(user.email, 'google.user@gmail.com');
  assert.equal(user.name, 'Google User');
  assert.equal(user.avatar, picture);
  assert.equal(user.role, 'user');
  assert.ok(user.google.emailVerifiedAt instanceof Date);
  assert.equal(user.passwordHash, undefined);
  const consumed = await api.Attempt.findById(attempt._id).lean();
  assert.equal(consumed.status, 'complete');
  assert.equal(consumed.codeVerifier, undefined);
  assert.equal(consumed.nonceDigest, undefined);
  const me = await api.request('/me', { cookie: api.cookieFrom(result, sessionCookie) });
  assert.equal(me.status, 200);
  assert.deepEqual(Object.keys(me.data.data.user).sort(), ['avatar', 'createdAt', 'email', 'id', 'name', 'role', 'updatedAt']);
  assert.equal(me.data.data.user.id, String(user._id));
  assert.ok(!me.text.includes(identity.sub));

  const noPassword = await api.request('/login', { method: 'POST', body: { email: user.email, password: 'Not a password' } });
  assert.equal(noPassword.status, 401);
  assert.equal(noPassword.data.error.message, 'Invalid email or password.');
});

test('returning login uses only sub and does not overwrite profile or ownership identity', async () => {
  const first = await api.begin();
  const initial = api.issue(first, { picture: 'https://lh3.googleusercontent.com/a/original' });
  redirected(await api.finish(first, initial.code), '/dashboard', true);
  const before = await api.User.findOne({ 'google.sub': initial.identity.sub }).lean();
  const existing = await api.User.create({ name: 'Local only', email: `${randomUUID()}@gmail.com`, passwordHash: 'unused fixture' });
  const again = await api.begin('login');
  const next = api.issue(again, { sub: initial.identity.sub, email: existing.email,
    name: 'A different name', picture: 'https://lh3.googleusercontent.com/a/replacement' });
  const res = await api.finish(again, next.code);
  redirected(res, '/dashboard', true);
  const me = await api.request('/me', { cookie: api.cookieFrom(res, sessionCookie) });
  assert.equal(me.data.data.user.id, String(before._id));
  assert.equal(me.data.data.user.email, before.email);
  assert.equal(me.data.data.user.name, before.name);
  assert.equal(me.data.data.user.avatar, before.avatar);
});

test('library verification rejects bad signatures, audiences, issuers, expiry and claim mismatches', async (t) => {
  const cases = [
    ['signature', {}, { invalidSignature: true }],
    ['audience', { aud: 'wrong.apps.googleusercontent.com' }],
    ['multi-audience without presenter', { aud: [clientId, 'wrong.apps.googleusercontent.com'], azp: undefined }],
    ['issuer', { iss: 'https://another.example.test' }],
    ['expiry', { exp: Math.floor(Date.now() / 1_000) - 5 }],
    ['issued in future', { iat: Math.floor(Date.now() / 1_000) + 1_800 }],
    ['not yet valid', { nbf: Math.floor(Date.now() / 1_000) + 60 }],
    ['nonce', { nonce: 'x'.repeat(43) }],
    ['presenter', { azp: 'wrong.apps.googleusercontent.com' }],
    ['subject', { sub: 'contains spaces' }],
    ['unverified email', { email_verified: false }],
    ['missing verification', { email_verified: undefined }],
    ['invalid email', { email: 'not-an-address' }],
  ];
  for (const [name, claims, options] of cases) {
    await t.test(name, async () => {
      const flow = await api.begin();
      const { code, identity } = api.issue(flow, claims, options);
      redirected(await api.finish(flow, code), pathFor('invalid'));
      assert.equal(await api.User.exists({ 'google.sub': identity.sub }), null);
    });
  }
  assert.ok(api.requests.some((url) => url.includes('certs')));
});

test('browser binding, state deadline, replacement, and replay are enforced before code exchange', async () => {
  const begin = await api.begin();
  const other = await api.begin();
  const { code } = api.issue(begin);
  const state = begin.url.searchParams.get('state');
  const exchanges = api.requests.length;
  assert.equal((await api.request(`/google/callback?state=${state}&code=${code}`,
    { method: 'HEAD', cookie: begin.cookie })).status, 405);
  for (const res of [
    await api.request(`/google/callback?code=${code}`, { cookie: begin.cookie }),
    await api.request(`/google/callback?state=${state}&state=${state}&code=${code}`, { cookie: begin.cookie }),
    await api.request(`/google/callback?state=${state}&code=${code}&error=access_denied`, { cookie: begin.cookie }),
    await api.request(`/google/callback?state=${'a'.repeat(43)}&code=${code}`, { cookie: begin.cookie }),
    await api.finish(begin, code, { cookie: undefined }),
    await api.finish(begin, code, { cookie: other.cookie }),
  ]) redirected(res, pathFor('invalid', 'login'));
  assert.equal(api.requests.length, exchanges);

  const replacement = await api.begin('register', { cookie: begin.cookie });
  assert.equal(replacement.cookie, begin.cookie);
  redirected(await api.finish(begin, code), pathFor('invalid', 'login'));
  const valid = api.issue(replacement);
  const outcomes = await Promise.all([api.finish(replacement, valid.code), api.finish(replacement, valid.code)]);
  assert.deepEqual(outcomes.map((res) => res.headers.get('Location')).sort(), ['/dashboard', '/login?google=invalid']);
  assert.equal(outcomes.filter((res) => api.cookieFrom(res, sessionCookie)).length, 1);

  const expired = await api.begin();
  const old = api.issue(expired);
  await api.Attempt.updateOne({ _id: digest(expired.cookie.split('=')[1]) }, { expiresAt: new Date(Date.now() - 10_000) });
  redirected(await api.finish(expired, old.code), pathFor('invalid', 'login'));
});

test('invalid PKCE and cancellation cannot issue a session, and a new attempt can start', async () => {
  const flow = await api.begin();
  const { code } = api.issue(flow);
  await api.Attempt.updateOne({ _id: digest(flow.cookie.split('=')[1]) }, { codeVerifier: 'x'.repeat(43) });
  redirected(await api.finish(flow, code), pathFor('invalid'));
  const next = await api.begin('register', { cookie: flow.cookie });
  const state = next.url.searchParams.get('state');
  redirected(await api.request(`/google/callback?state=${state}&error=access_denied&error_description=do-not-reflect`,
    { cookie: next.cookie }), pathFor('cancelled'));
  await api.begin('register', { cookie: next.cookie });
});

test('new registration supports verified Workspace claims and validates optional profile values', async () => {
  const supported = await api.begin();
  const workspace = api.issue(supported, { email: `${randomUUID()}@workspace.example`, hd: 'workspace.example',
    picture: 'https://lh3.googleusercontent.com.attacker.example/a/test', name: '\u202E   ' });
  redirected(await api.finish(supported, workspace.code), '/dashboard', true);
  const user = await api.User.findOne({ 'google.sub': workspace.identity.sub }).lean();
  assert.equal(user.name, 'Google user');
  assert.equal(user.avatar, null);

  const unsupported = await api.begin();
  const outside = api.issue(unsupported, { email: `${randomUUID()}@outside.example` });
  redirected(await api.finish(unsupported, outside.code), pathFor('email_not_supported'));
  const login = await api.begin('login');
  redirected(await api.finish(login, api.issue(login).code), pathFor('not_registered', 'login'));
});

test('an existing email is never linked and the local user keeps its preferences and role', async () => {
  const email = `${randomUUID()}@gmail.com`;
  const local = await api.User.create({ name: 'Local user', email, role: 'admin', passwordHash: 'unchanged', avatar: 'local-avatar' });
  const flow = await api.begin();
  const { code } = api.issue(flow, { email: email.toUpperCase() });
  redirected(await api.finish(flow, code), pathFor('use_existing_sign_in'));
  const after = await api.User.findById(local.id).select('+google +passwordHash');
  assert.equal(after.google, undefined);
  assert.equal(after.name, local.name);
  assert.equal(after.role, 'admin');
  assert.equal(after.passwordHash, local.passwordHash);
  assert.equal(after.avatar, 'local-avatar');
});

test('concurrent registrations respect both identity and email indexes', async () => {
  const common = { sub: randomUUID(), email: `${randomUUID()}@gmail.com` };
  const same = await Promise.all([api.begin(), api.begin()]);
  const results = await Promise.all(same.map((flow) => api.finish(flow, api.issue(flow, common).code)));
  results.forEach((res) => redirected(res, '/dashboard', true));
  assert.equal(await api.User.countDocuments({ 'google.sub': common.sub }), 1);

  const email = `${randomUUID()}@gmail.com`;
  const other = await Promise.all([api.begin(), api.begin()]);
  const race = await Promise.all(other.map((flow) => api.finish(flow, api.issue(flow, { email }).code)));
  assert.deepEqual(race.map((res) => res.headers.get('Location')).sort(),
    ['/dashboard', '/register?google=use_existing_sign_in']);
  assert.equal(await api.User.countDocuments({ email }), 1);
});

test('an active SlideForge session blocks start and callback, including a password sign-in during exchange', async () => {
  const email = `${randomUUID()}@gmail.com`;
  const password = 'legacy-password-fixture';
  const local = await api.request('/register', { method: 'POST', body: { name: 'Legacy account', email, password } });
  assert.equal(local.status, 201);
  const session = api.cookieFrom(local, sessionCookie);
  assert.equal((await api.request('/google/start', { method: 'POST', origin: api.publicOrigin, cookie: session,
    body: { intent: 'login' } })).status, 409);
  const active = await api.begin();
  const blocked = await api.finish(active, api.issue(active).code, { cookie: `${active.cookie}; ${session}` });
  redirected(blocked, pathFor('active_session'));
  assert.equal(blocked.headers.getSetCookie().length, 0);

  const flow = await api.begin();
  let entered;
  let resume;
  const exchanging = new Promise((resolve) => { entered = resolve; });
  const released = new Promise((resolve) => { resume = resolve; });
  const { code, identity } = api.issue(flow, {}, { beforeExchange: () => { entered(); return released; } });
  const callback = api.finish(flow, code);
  await exchanging;
  try {
    const auth = await api.request('/login', { method: 'POST', cookie: flow.cookie, body: { email, password } });
    assert.equal(auth.status, 200);
    assert.ok(api.cookieFrom(auth, sessionCookie));
    assert.ok(auth.headers.getSetCookie().some((value) => value.startsWith(api.browserCookie) && value.includes('1970')));
  } finally {
    resume();
  }
  redirected(await callback, pathFor('invalid'));
  assert.equal(await api.User.exists({ 'google.sub': identity.sub }), null);
});

test('provider and database errors stay generic and do not set a session', async (t) => {
  const log = t.mock.method(console, 'warn', () => {});
  const flow = await api.begin();
  const { code } = api.issue(flow, {}, { beforeExchange: () => { throw new Error('private-provider-body'); } });
  const failed = await api.finish(flow, code);
  redirected(failed, pathFor('unavailable'));
  assert.ok(!failed.text.includes('private-provider-body'));

  const db = await api.begin();
  const proof = api.issue(db);
  t.mock.method(api.User, 'create', async () => { throw new Error('private-mongo-uri'); });
  const unavailable = await api.finish(db, proof.code);
  redirected(unavailable, pathFor('unavailable'));
  assert.ok(!unavailable.text.includes('private-mongo-uri'));

  await api.mongoose.disconnect();
  try {
    const start = await api.request('/google/start', { method: 'POST', origin: api.publicOrigin, body: { intent: 'login' } });
    assert.equal(start.status, 503);
    assert.equal(start.headers.getSetCookie().length, 0);
  } finally {
    await api.mongoose.connect(process.env.MONGODB_URI);
  }
  const recorded = JSON.stringify(log.mock.calls.map(({ arguments: args }) => args));
  assert.match(recorded, /auth\.google\.callback_failed/);
  for (const value of [clientSecret, code, proof.code, 'private-provider-body', 'private-mongo-uri']) {
    assert.ok(!recorded.includes(value));
  }
});

test('initiation requires the public origin and success redirects only to approved workspace paths', async () => {
  for (const origin of [undefined, 'null', 'https://outside.example.test']) {
    const res = await api.request('/google/start', { method: 'POST', origin, body: { intent: 'register' } });
    assert.equal(res.status, 403);
    assert.equal(res.headers.getSetCookie().length, 0);
  }
  for (const returnTo of ['https://outside.example.test', '//outside.example.test', '/\\outside.example.test',
    '/%2f%2foutside.example.test', '/api/auth/me', '/dashboard?next=https://outside.example.test', '/dashboard\n']) {
    const flow = await api.begin('register', { returnTo });
    const result = await api.finish(flow, api.issue(flow).code);
    redirected(result, '/dashboard', true);
  }
});

test('production index check includes unique subject and attempt TTL; users need at least one valid credential', async () => {
  await api.verifyDatabaseIndexes();
  const indexes = await api.User.collection.indexes();
  const google = indexes.find(({ key }) => key['google.sub'] === 1);
  assert.deepEqual(google.partialFilterExpression, { 'google.sub': { $type: 'string' } });
  assert.equal(google.unique, true);
  assert.ok(indexes.some(({ key, unique }) => key.email === 1 && unique));
  assert.ok((await api.Attempt.collection.indexes()).some(({ key, expireAfterSeconds }) => key.expiresAt === 1 && expireAfterSeconds === 0));
  const newUser = { name: 'No credentials', email: `${randomUUID()}@gmail.com` };
  await assert.rejects(api.User.create(newUser), /passwordHash/);
  await assert.rejects(api.User.create({ ...newUser, google: { sub: 'with spaces', linkedAt: new Date(),
    emailVerifiedAt: new Date() } }), /google\.sub/);
});

test('deployment index command applies the auth indexes before the readiness check', () => {
  const connection = new URL(process.env.MONGODB_URI);
  connection.pathname = '/google_index_deployment';
  const run = (...args) => spawnSync(process.execPath, ['scripts/db-indexes.mjs', ...args], {
    encoding: 'utf8', timeout: 20_000, cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, NODE_ENV: 'production', AI_PROVIDER: 'openai', MONGODB_URI: connection.href,
      UPLOAD_STORAGE_PATH: process.cwd() },
  });
  assert.equal(run().status, 1);
  const applied = run('--apply');
  assert.equal(applied.status, 0, applied.stderr);
  const verified = run();
  assert.equal(verified.status, 0, verified.stderr);
  assert.match(verified.stdout, /Required database indexes verified/);
});

test('OAuth traffic has a separate credential rate limit', async () => {
  const clientIp = '203.0.113.1';
  for (let i = 0; i < 25; i += 1) {
    const res = await api.request('/google/callback?state=invalid', { clientIp });
    assert.equal(res.status, 303);
  }
  assert.equal((await api.request('/google/callback?state=invalid', { clientIp })).status, 429);
  const password = await api.request('/login', { clientIp, method: 'POST',
    body: { email: 'nonexistent@gmail.com', password: 'wrong' } });
  assert.equal(password.status, 401);
});
