import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { sessionCookie, startGoogleFixture } from './google-oauth-fixture.mjs';

const password = 'link-fixture-password';
let api, Project, hashPassword;
before(async (t) => {
  api = await startGoogleFixture(t, { allowNewUsers: false });
  ({ default: Project } = await import('../src/models/Project.js'));
  ({ hashPassword } = await import('../src/utils/password.js'));
});

const browserAndSession = (flow, session) => `${flow.cookie}; ${session}`;
const bindingId = (flow) => createHash('sha256').update(flow.cookie.split('=')[1]).digest('base64url');

async function register() {
  const email = `${randomUUID()}@example.test`;
  const res = await api.request('/register', { method: 'POST', body: { name: 'Password owner', email, password } });
  assert.equal(res.status, 201, res.text);
  return { user: res.data.data.user, cookie: api.cookieFrom(res, sessionCookie) };
}

async function start(owner, options = {}) {
  const res = await api.request('/google/link/start', { method: 'POST', origin: api.publicOrigin, body: {},
    cookie: owner.cookie, ...options });
  assert.equal(res.status, 200, res.text);
  return { res, cookie: api.cookieFrom(res, api.browserCookie), url: new URL(res.data.data.authorizationUrl) };
}

function callbackResult(res, location) {
  assert.equal(res.status, 303, res.text);
  assert.equal(res.headers.get('Location'), location);
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(api.cookieFrom(res, sessionCookie), undefined);
}

const status = (cookie, options = {}) => api.request('/google/link/status', { cookie, ...options });

function confirm(cookie, tag, options = {}) {
  return api.request('/google/link/confirm', { method: 'POST', origin: api.publicOrigin, cookie,
    headers: tag ? { 'If-Match': tag } : {}, body: { confirmed: true, password }, ...options });
}

async function stageLink(owner, options = {}) {
  const flow = await start(owner, options);
  const proof = api.issue(flow, { email: owner.user.email.toUpperCase(), name: 'Replace me',
    picture: 'https://lh3.googleusercontent.com/a/ignore' });
  const cookie = browserAndSession(flow, owner.cookie);
  callbackResult(await api.finish(flow, proof.code, { cookie }), '/dashboard?googleLink=pending');
  const pending = await status(cookie);
  assert.equal(pending.status, 200, pending.text);
  assert.deepEqual(pending.data.data, { status: 'pending', email: owner.user.email });
  const tag = pending.headers.get('ETag');
  assert.match(tag, /^"[A-Za-z0-9_-]{43}"$/);
  return { flow, cookie, tag, proof };
}

test('linking is staged, preserves the original account and enables both sign-in methods', async () => {
  const owner = await register();
  await api.User.updateOne({ _id: owner.user.id }, { role: 'admin', avatar: 'existing-avatar' });
  const original = await api.User.findById(owner.user.id).select('+passwordHash').lean();
  const project = await Project.create({ user: owner.user.id, name: 'Owned before linking' });
  assert.deepEqual((await status(owner.cookie)).data.data, { status: 'eligible' });
  const link = await stageLink(owner);
  assert.equal(await api.User.exists({ _id: owner.user.id, 'google.sub': link.proof.identity.sub }), null);
  assert.equal((await api.Attempt.findById(bindingId(link.flow))).codeVerifier, undefined);
  const result = await confirm(link.cookie, link.tag);
  assert.equal(result.status, 200, result.text);
  assert.deepEqual(result.data.data, { status: 'linked' });
  assert.deepEqual(result.headers.getSetCookie(), []);
  assert.equal(await api.Attempt.exists({ _id: bindingId(link.flow) }), null);

  const saved = await api.User.findById(owner.user.id).select('+google +passwordHash +googleLinkSession').lean();
  const { google: identity, googleLinkSession, ...preserved } = saved;
  assert.deepEqual(preserved, original, 'only the private identity and linking session fields may change');
  assert.equal(identity.sub, link.proof.identity.sub);
  assert.equal(googleLinkSession, undefined);
  assert.equal(await api.User.countDocuments({ email: owner.user.email }), 1);
  assert.equal(String((await Project.findById(project.id)).user), owner.user.id);
  assert.equal((await confirm(link.cookie, link.tag)).status, 409);

  const passwordLogin = await api.request('/login', { method: 'POST', body: { email: owner.user.email, password } });
  assert.equal(passwordLogin.data.data.user.id, owner.user.id);
  const google = await api.begin('login');
  const returning = await api.finish(google, api.issue(google, { sub: saved.google.sub, email: 'changed@gmail.com' }).code);
  assert.equal(returning.headers.get('Location'), '/dashboard');
  const me = await api.request('/me', { cookie: api.cookieFrom(returning, sessionCookie) });
  assert.equal(me.data.data.user.id, owner.user.id);
  assert.equal(me.data.data.user.avatar, 'existing-avatar');
  for (const value of [saved.google.sub, original.passwordHash, link.proof.code]) {
    assert.ok(!me.text.includes(value));
    assert.ok(!result.text.includes(value));
  }
});

test('an incorrect password consumes the confirmation and keeps the local session usable', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  const wrong = await confirm(link.cookie, link.tag, { body: { confirmed: true, password: 'incorrect' } });
  assert.equal(wrong.status, 403);
  assert.equal(wrong.data.error.code, 'INVALID_PASSWORD');
  assert.equal((await api.request('/me', { cookie: owner.cookie })).status, 200);
  assert.equal((await confirm(link.cookie, link.tag)).status, 409);
  assert.equal(await api.User.exists({ _id: owner.user.id, 'google.sub': { $exists: true } }), null);
});

test('unverified, mismatched, or already-claimed Google identities never become pending', async () => {
  const owner = await register();
  const claimed = randomUUID();
  await api.User.create({ name: 'Another owner', email: `${randomUUID()}@example.test`,
    google: { sub: claimed, linkedAt: new Date(), emailVerifiedAt: new Date() } });
  for (const [details, expected] of [
    [{ email: owner.user.email, email_verified: false }, 'invalid'],
    [{ email: 'nonmatching@example.test' }, 'email_mismatch'],
    [{ email: owner.user.email, sub: claimed }, 'link_conflict'],
  ]) {
    const flow = await start(owner);
    const cookie = browserAndSession(flow, owner.cookie);
    callbackResult(await api.finish(flow, api.issue(flow, details).code, { cookie }), `/dashboard?googleLink=${expected}`);
    assert.deepEqual((await status(cookie)).data.data, { status: 'eligible' });
  }
  assert.equal(await api.User.countDocuments({ 'google.sub': claimed }), 1);
});

test('existing Google identities cannot be replaced and Google-only sessions cannot link', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  assert.equal((await confirm(link.cookie, link.tag)).status, 200);
  const googleLogin = await api.begin('login');
  const welcome = await api.finish(googleLogin, api.issue(googleLogin, { sub: link.proof.identity.sub }).code);
  for (const cookie of [owner.cookie, api.cookieFrom(welcome, sessionCookie)]) {
    const res = await api.request('/google/link/start', { method: 'POST', origin: api.publicOrigin, cookie, body: {} });
    assert.equal(res.status, 409);
    assert.deepEqual((await status(cookie)).data.data, { status: 'linked' });
  }
  const plainJwt = `${sessionCookie}${api.signAccessToken({ id: (await register()).user.id, role: 'user' })}`;
  const noPasswordProof = await api.request('/google/link/start', { method: 'POST',
    origin: api.publicOrigin, cookie: plainJwt, body: {} });
  assert.equal(noPasswordProof.status, 403);
});

test('expired confirmations and preconditions from stale tabs cannot approve a newer identity', async () => {
  const owner = await register();
  const first = await stageLink(owner);
  await api.Attempt.updateOne({ _id: bindingId(first.flow) }, { expiresAt: new Date(Date.now() - 1_000) });
  assert.equal((await confirm(first.cookie, first.tag)).status, 409);
  const fresh = await stageLink(owner, { cookie: first.cookie });
  assert.equal(fresh.flow.cookie, first.flow.cookie);
  assert.notEqual(fresh.tag, first.tag);
  assert.equal((await confirm(fresh.cookie, first.tag)).status, 412);
  assert.equal((await confirm(fresh.cookie, fresh.tag)).status, 200);
  assert.ok(await api.User.exists({ _id: owner.user.id, 'google.sub': fresh.proof.identity.sub }));
});

test('wrong browser, wrong user, and session changes fail at callback or confirmation', async () => {
  const owner = await register();
  const other = await register();
  const flow = await start(owner);
  const proof = api.issue(flow, { email: owner.user.email });
  callbackResult(await api.finish(flow, proof.code, { cookie: browserAndSession(flow, other.cookie) }), '/login?google=invalid');
  callbackResult(await api.finish(flow, proof.code, { cookie: owner.cookie }), '/login?google=invalid');
  const cookie = browserAndSession(flow, owner.cookie);
  callbackResult(await api.finish(flow, proof.code, { cookie }), '/dashboard?googleLink=pending');
  const tag = (await status(cookie)).headers.get('ETag');
  assert.equal((await confirm(browserAndSession(flow, other.cookie), tag)).status, 409);
  assert.equal((await confirm(owner.cookie, tag)).status, 409);
  const next = await api.request('/login', { method: 'POST', body: { email: owner.user.email, password } });
  const newSession = api.cookieFrom(next, sessionCookie);
  assert.notEqual(newSession, owner.cookie);
  assert.equal((await confirm(browserAndSession(flow, newSession), tag)).status, 409);
  assert.equal((await confirm(cookie, tag)).status, 403);
  assert.equal(await api.User.exists({ _id: owner.user.id, 'google.sub': { $exists: true } }), null);
});

test('an expired JWT cannot confirm even when the browser and pending confirmation are intact', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  const claims = jwt.decode(owner.cookie.slice(sessionCookie.length));
  const now = Math.floor(Date.now() / 1_000);
  const jwtToken = jwt.sign({ ...claims, iat: now - 20, exp: now - 1 }, process.env.JWT_SECRET, { algorithm: 'HS256' });
  assert.equal((await confirm(`${link.flow.cookie}; ${sessionCookie}${jwtToken}`, link.tag)).status, 401);
  assert.ok(await api.Attempt.exists({ _id: bindingId(link.flow), status: 'link-ready' }));
});

test('logout durably rejects the original JWT even if only the auth cookie was sent to logout', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  assert.equal((await api.request('/logout', { method: 'POST', cookie: owner.cookie })).status, 200);
  assert.ok(await api.Attempt.exists({ _id: bindingId(link.flow), status: 'link-ready' }),
    'the result must not depend on deletion of the confirmation');
  assert.equal((await confirm(link.cookie, link.tag)).status, 403);
  assert.deepEqual((await status(link.cookie)).data.data, { status: 'sign_in_required' });
  const restart = await api.request('/google/link/start', { method: 'POST', origin: api.publicOrigin,
    cookie: owner.cookie, body: {} });
  assert.equal(restart.status, 403);
  assert.equal((await api.request('/me', { cookie: owner.cookie })).status, 200,
    'ordinary access JWT behavior is unchanged');
});

test('logout during confirmation wins even after its password was read', async (t) => {
  const owner = await register();
  const link = await stageLink(owner);
  let writeReached, release;
  const saved = new Promise((resolve) => { writeReached = resolve; });
  const wait = new Promise((resolve) => { release = resolve; });
  const originalUpdate = api.User.updateOne;
  t.mock.method(api.User, 'updateOne', function update(filter, changes, options) {
    if (!changes.$set?.google) return originalUpdate.call(this, filter, changes, options);
    writeReached();
    return wait.then(() => originalUpdate.call(this, filter, changes, options));
  });
  const confirming = confirm(link.cookie, link.tag);
  await Promise.race([saved, confirming.then((result) => assert.fail(`Link did not reach the write: ${result.text}`))]);
  try {
    assert.equal((await api.request('/logout', { method: 'POST', cookie: owner.cookie })).status, 200);
  } finally {
    release();
  }
  assert.equal((await confirming).status, 409);
  assert.equal(await api.User.exists({ _id: owner.user.id, 'google.sub': { $exists: true } }), null);
});

test('password changes cancel pending linking even if the replacement password is supplied', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  const newPassword = 'new-fixture-password';
  await api.User.updateOne({ _id: owner.user.id }, { $set: { passwordHash: await hashPassword(newPassword) } });
  assert.equal((await confirm(link.cookie, link.tag, { body: { confirmed: true, password: newPassword } })).status, 403);
  assert.deepEqual((await status(link.cookie)).data.data, { status: 'sign_in_required' });
  assert.equal(await api.User.exists({ _id: owner.user.id, 'google.sub': { $exists: true } }), null);
});

test('changing the local email invalidates a previously verified email match', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  await api.User.updateOne({ _id: owner.user.id }, { $set: { email: `${randomUUID()}@example.test` } });
  assert.equal((await confirm(link.cookie, link.tag)).status, 409);
  assert.equal(await api.User.exists({ _id: owner.user.id, 'google.sub': { $exists: true } }), null);
});

test('concurrent confirmations choose one winner per attempt, user, and Google subject', async () => {
  const owner = await register();
  const first = await stageLink(owner);
  const same = await Promise.all([confirm(first.cookie, first.tag), confirm(first.cookie, first.tag)]);
  assert.deepEqual(same.map(({ status: code }) => code).sort(), [200, 409]);

  const sameOwner = await register();
  const links = await Promise.all([stageLink(sameOwner), stageLink(sameOwner)]);
  const twoIdentities = await Promise.all(links.map((link) => confirm(link.cookie, link.tag)));
  assert.deepEqual(twoIdentities.map(({ status: code }) => code).sort(), [200, 409]);
  const identity = await api.User.findById(sameOwner.user.id).select('+google').lean();
  assert.ok(links.some((link) => link.proof.identity.sub === identity.google.sub));

  const claimants = await Promise.all([register(), register()]);
  const subject = randomUUID();
  const offers = await Promise.all(claimants.map(async (local) => {
    const flow = await start(local);
    const cookie = browserAndSession(flow, local.cookie);
    const proof = api.issue(flow, { email: local.user.email, sub: subject });
    callbackResult(await api.finish(flow, proof.code, { cookie }), '/dashboard?googleLink=pending');
    return { cookie, tag: (await status(cookie)).headers.get('ETag') };
  }));
  const competing = await Promise.all(offers.map(({ cookie, tag }) => confirm(cookie, tag)));
  assert.deepEqual(competing.map(({ status: code }) => code).sort(), [200, 409]);
  assert.equal(await api.User.countDocuments({ 'google.sub': subject }), 1);
});

test('provider failure, cancellation and database errors do not link or issue a session', async (t) => {
  const owner = await register();
  const flow = await start(owner);
  const cookie = browserAndSession(flow, owner.cookie);
  const unavailable = api.issue(flow, { email: owner.user.email }, {
    beforeExchange() { throw new Error('provider-credential-marker'); },
  });
  const failed = await api.finish(flow, unavailable.code, { cookie });
  callbackResult(failed, '/dashboard?googleLink=unavailable');
  assert.ok(!failed.text.includes('provider-credential-marker'));

  const next = await start(owner, { cookie });
  const query = new URLSearchParams({ state: next.url.searchParams.get('state'), error: 'access_denied' });
  callbackResult(await api.request(`/google/callback?${query}`, { cookie: browserAndSession(next, owner.cookie) }),
    '/dashboard?googleLink=cancelled');
  const link = await stageLink(owner);
  const originalUpdate = api.User.updateOne;
  t.mock.method(api.User, 'updateOne', function update(filter, changes, options) {
    if (changes.$set?.google) throw new Error('private-mongo-marker');
    return originalUpdate.call(this, filter, changes, options);
  });
  const failedWrite = await confirm(link.cookie, link.tag);
  assert.equal(failedWrite.status, 503);
  assert.ok(!failedWrite.text.includes('private-mongo-marker'));
  assert.equal((await confirm(link.cookie, link.tag)).status, 409);
  assert.deepEqual((await status(link.cookie)).data.data, { status: 'eligible' });
});

test('logout during database outage is not acknowledged until linking authority can be revoked', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  await api.mongoose.disconnect();
  try {
    const res = await api.request('/logout', { method: 'POST', cookie: owner.cookie });
    assert.equal(res.status, 503);
    assert.deepEqual(res.headers.getSetCookie(), []);
    assert.equal((await confirm(link.cookie, link.tag)).status, 503);
  } finally {
    await api.mongoose.connect(process.env.MONGODB_URI);
  }
  assert.equal((await api.request('/logout', { method: 'POST', cookie: owner.cookie })).status, 200);
  assert.equal((await confirm(link.cookie, link.tag)).status, 403);
});

test('sensitive operations require authenticated same-origin JSON and explicit confirmation', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  const startRoute = '/google/link/start';
  assert.equal((await api.request(startRoute, { method: 'POST', origin: api.publicOrigin, body: {} })).status, 401);
  for (const origin of [undefined, 'null', 'https://outside.example.test']) {
    assert.equal((await api.request(startRoute, { method: 'POST', origin, cookie: owner.cookie, body: {} })).status, 403);
    assert.equal((await confirm(link.cookie, link.tag, { origin })).status, 403);
  }
  assert.equal((await api.request(startRoute, { method: 'POST', origin: api.publicOrigin, cookie: owner.cookie,
    body: { returnTo: 'https://outside.example.test' } })).status, 400);
  assert.equal((await status(link.cookie, { origin: 'https://outside.example.test' })).status, 403);
  assert.equal((await confirm(link.cookie, undefined)).status, 428);
  assert.equal((await confirm(link.cookie, '*')).status, 412);
  assert.equal((await confirm(link.cookie, link.tag, { body: { password, confirmed: false } })).status, 400);
  assert.equal((await confirm(link.cookie, link.tag)).status, 200);
});

test('confirmation is account-rate-limited across different clients', async () => {
  const owner = await register();
  const link = await stageLink(owner);
  for (let i = 0; i < 5; i += 1) {
    const res = await confirm(link.cookie, '*', { clientIp: `203.0.113.${i + 1}` });
    assert.equal(res.status, 412);
  }
  const throttled = await confirm(link.cookie, link.tag, { clientIp: '203.0.113.6' });
  assert.equal(throttled.status, 429);
});
