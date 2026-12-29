import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';

export const clientId = 'slideforge-test.apps.googleusercontent.com';
export const clientSecret = 'fixture-google-secret-never-use';
export const sessionCookie = 'slideforge_token=';

export async function startGoogleFixture(t, { allowNewUsers = true, secure = true,
  publicOrigin = secure ? 'https://slides.example.test' : 'http://localhost:5173' } = {}) {
  const bundled = fileURLToPath(new URL('../.mongodb/bin/mongod.exe', import.meta.url));
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (process.platform === 'win32' && existsSync(bundled) ? bundled : undefined);
  const mongo = await MongoMemoryServer.create({ binary: { systemBinary } });
  t.after(() => mongo.stop());
  const callbackUri = `${publicOrigin}/api/auth/google/callback`;
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: mongo.getUri(), AI_PROVIDER: 'mock', CORS_ORIGIN: publicOrigin,
    TRUST_PROXY: '127.0.0.1', JWT_SECRET: 'slideforge-auth-fixtures-do-not-use-in-production',
    COOKIE_SECURE: String(secure), GOOGLE_OAUTH_ENABLED: 'true', GOOGLE_OAUTH_ALLOW_NEW_USERS: String(allowNewUsers),
    GOOGLE_OAUTH_CLIENT_ID: clientId, GOOGLE_OAUTH_CLIENT_SECRET: clientSecret, GOOGLE_OAUTH_REDIRECT_URI: callbackUri,
    LOG_LEVEL: 'warn',
  });
  const { default: app } = await import('../src/app.js');
  const { default: mongoose } = await import('mongoose');
  const { default: User } = await import('../src/models/User.js');
  const { default: Attempt } = await import('../src/models/GoogleOAuthAttempt.js');
  const { verifyDatabaseIndexes } = await import('../src/config/db.js');
  const { signAccessToken } = await import('../src/services/tokenService.js');
  await mongoose.connect(process.env.MONGODB_URI);
  t.after(() => mongoose.disconnect());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  await verifyDatabaseIndexes();
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const { privateKey: wrongKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const codes = new Map();
  const requests = [];
  const transport = Object.getPrototypeOf(new OAuth2Client().transporter);
  t.mock.method(transport, 'request', async function provider(request) {
    const endpoint = new URL(request.url);
    requests.push(endpoint.href);
    if (endpoint.hostname === 'www.googleapis.com') {
      assert.match(endpoint.pathname, /^\/oauth2\/v[13]\/certs$/);
      const data = endpoint.pathname.includes('/v3/')
        ? { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'fixture-key', alg: 'RS256' }] }
        : { 'fixture-key': publicKey.export({ format: 'pem', type: 'spki' }) };
      return { data, headers: new Headers({ 'Cache-Control': 'max-age=60' }) };
    }
    assert.equal(endpoint.href, 'https://oauth2.googleapis.com/token');
    assert.equal(request.method, 'POST');
    const fields = new URLSearchParams(request.data);
    assert.equal(fields.get('client_id'), clientId);
    assert.equal(fields.get('redirect_uri'), callbackUri);
    assert.equal(fields.get('grant_type'), 'authorization_code');
    assert.equal(fields.get('client_secret'), clientSecret);
    const code = fields.get('code');
    const entry = codes.get(code);
    const challenge = createHash('sha256').update(fields.get('code_verifier') ?? '').digest('base64url');
    if (!entry || challenge !== entry.challenge) {
      throw Object.assign(new Error('Private fixture error: authorization code or verifier rejected'), {
        response: { data: { error: 'invalid_grant' }, status: 400 },
      });
    }
    codes.delete(code);
    if (entry.beforeExchange) await entry.beforeExchange();
    const token = jwt.sign(entry.claims, entry.invalidSignature ? wrongKey : privateKey,
      { algorithm: 'RS256', keyid: 'fixture-key' });
    return { data: { id_token: token, access_token: 'private-fixture-access-token',
      refresh_token: 'unexpected-fixture-refresh-token' } };
  });

  let ip = 0;
  async function request(path, { method = 'GET', body, cookie, origin, clientIp, headers: extraHeaders } = {}) {
    // Do not reuse sockets across tests that run synchronous child processes.
    const headers = { Connection: 'close', 'X-Forwarded-For': clientIp || `198.51.100.${++ip}`, ...extraHeaders };
    if (origin !== undefined) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth${path}`, {
      method, redirect: 'manual', headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, text,
      data: text && response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : null };
  }
  const cookieFrom = (res, name) => res.headers.getSetCookie().find((value) => value.startsWith(name))?.split(';')[0];
  const browserCookie = secure ? '__Host-slideforge_google_flow=' : 'slideforge_google_flow=';
  async function begin(intent = 'register', options = {}) {
    const { returnTo, ...requestOptions } = options;
    const res = await request('/google/start', { method: 'POST', origin: publicOrigin,
      body: { intent, ...(returnTo !== undefined && { returnTo }) }, ...requestOptions });
    assert.equal(res.status, 200, res.text);
    return { res, cookie: cookieFrom(res, browserCookie), url: new URL(res.data.data.authorizationUrl) };
  }
  function issue(flow, claims = {}, options = {}) {
    const now = Math.floor(Date.now() / 1_000);
    const code = randomUUID();
    const identity = {
      sub: randomUUID(), iss: 'https://accounts.google.com', aud: clientId, azp: clientId,
      nonce: flow.url.searchParams.get('nonce'), iat: now, exp: now + 600,
      email: `${randomUUID()}@gmail.com`, email_verified: true, name: 'Google Fixture', ...claims,
    };
    codes.set(code, { claims: identity, challenge: flow.url.searchParams.get('code_challenge'), ...options });
    return { code, identity };
  }
  function finish(flow, code, options = {}) {
    const query = new URLSearchParams({ state: flow.url.searchParams.get('state'), code });
    return request(`/google/callback?${query}`, { cookie: flow.cookie, ...options });
  }
  return { User, Attempt, mongoose, verifyDatabaseIndexes, signAccessToken, requests, request, begin, issue, finish,
    publicOrigin, callbackUri, cookieFrom, browserCookie, apiOrigin: `http://127.0.0.1:${server.address().port}` };
}
