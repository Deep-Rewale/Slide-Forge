import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import JSZip from 'jszip';
import { setTimeout as delay } from 'node:timers/promises';

process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.TRUST_PROXY = '';
process.env.STORAGE_PROVIDER = 'local';
process.env.AI_PROVIDER = 'mock';
process.env.LOG_LEVEL = 'error';
process.env.UPLOAD_STORAGE_PATH = await fs.mkdtemp(path.join(os.tmpdir(), 'slideforge-boundaries-'));

const { default: app } = await import('../src/app.js');
const { default: env } = await import('../src/config/env.js');
const { verifyAccessToken, signAccessToken } = await import('../src/services/tokenService.js');
const storage = await import('../src/services/storageService.js');
const { inspectOfficeArchive } = await import('../src/services/parsers/officeArchive.js');
const { matchesImageType, addImageElement } = await import('../src/services/presentation/pptx/elements/imageElement.js');
const { resolveTheme } = await import('../src/services/presentation/pptx/pptxTheme.js');
const { default: openai } = await import('../src/services/ai/providers/openaiProvider.js');
const { default: gemini } = await import('../src/services/ai/providers/geminiProvider.js');

test('HTTP boundaries: origin policy, request IDs, no-cache, and unavailable readiness', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const logout = (headers) => fetch(`${base}/auth/logout`, { method: 'POST', headers });
  const denied = await logout({ Origin: 'https://unapproved.example', 'X-Request-Id': 'ignored' });
  assert.equal(denied.status, 403);
  assert.match(denied.headers.get('x-request-id'), /^[a-f0-9-]{36}$/);
  assert.equal(denied.headers.get('cache-control'), 'no-store');
  assert.equal((await logout({ 'Sec-Fetch-Site': 'same-site' })).status, 403);
  const allowed = await logout({ Origin: 'http://localhost:5173' });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.equal((await logout({})).status, 200);
  assert.equal((await fetch(`${base}/health/live`)).status, 200);
  const ready = await fetch(`${base}/health/ready`);
  assert.equal(ready.status, 503);
  assert.equal((await ready.json()).data.dependencies.database, 'unavailable');
  const missing = await fetch(`${base}/unknown?private=fixture`);
  assert.equal(missing.status, 404);
  assert.doesNotMatch(await missing.text(), /private|fixture/);
  assert.equal(app.get('trust proxy'), false);
});

test('signed sessions accept the configured algorithm only', () => {
  assert.equal(verifyAccessToken(signAccessToken({ id: 'test', role: 'user' })).sub, 'test');
  const otherAlgorithm = jwt.sign({}, env.jwt.secret, {
    algorithm: 'HS384', subject: 'test', audience: 'slideforge-web', issuer: 'slideforge-api',
  });
  assert.throws(() => verifyAccessToken(otherAlgorithm), { code: 'UNAUTHORIZED' });
});

test('normal Office fixtures pass, and the archive reader enforces byte and count budgets', async () => {
  for (const kind of ['docx', 'pptx', 'xlsx']) {
    const file = path.join('test', 'fixtures', `sample.${kind}`);
    await inspectOfficeArchive(file);
    await assert.rejects(inspectOfficeArchive(file, { entries: 1 }), /too many entries/);
    await assert.rejects(inspectOfficeArchive(file, { totalBytes: 10 }), /decompression limits/);
  }
  const zip = new JSZip();
  zip.file('word/document.xml', '<!DOCTYPE document><document/>');
  const file = path.join(process.env.UPLOAD_STORAGE_PATH, 'declaration.docx');
  await fs.writeFile(file, await zip.generateAsync({ type: 'nodebuffer' }));
  await assert.rejects(inspectOfficeArchive(file), /Unsupported Office XML declaration/);
});

test('PPTX embedding checks declared image type against the real bytes', async () => {
  const png = await fs.readFile('test/fixtures/sample.png');
  assert.equal(matchesImageType('image/png', png), true);
  assert.equal(matchesImageType('image/jpeg', png), false);
});

test('PPTX picture is centered without stretching a wide PNG into a square', async () => {
  const png = await fs.readFile('test/fixtures/sample.png');
  const box = { x: 2, y: 1, w: 4, h: 4 };
  let placed;
  const slide = { addShape() {}, addImage(options) { placed = options; } };
  assert.equal(addImageElement(slide, {
    box, theme: resolveTheme('professional'), image: { contentType: 'image/png', data: png.toString('base64') },
  }).placed, true);
  assert.ok(Math.abs(placed.w / placed.h - png.readUInt32BE(16) / png.readUInt32BE(20)) < 0.0001);
  assert.equal(placed.x + placed.w / 2, 4);
  assert.equal(placed.y + placed.h / 2, 3);
  assert.ok(placed.h < placed.w);
});

test('local storage moves, bounds reads, verifies keys, and cleans aged staging', async () => {
  const staged = path.join(storage.stagingDir(), `${randomUUID()}.txt`);
  await fs.writeFile(staged, 'abcd');
  const key = await storage.put(staged, `${randomUUID()}.txt`);
  assert.equal((await storage.read(key, 4)).toString(), 'abcd');
  await assert.rejects(storage.read(key, 3), /read limit/);
  await assert.rejects(fs.stat(staged), { code: 'ENOENT' });
  assert.throws(() => storage.assertStorageKey('tmp/file.txt'), /Invalid storage key/);
  const generated = await storage.writeGenerated('fixture.pptx', Buffer.from('deck'));
  assert.equal((await storage.read(generated, 4)).toString(), 'deck');
  await storage.remove(generated, { strict: true });
  await storage.remove(generated, { strict: true });
  await fs.writeFile(staged, 'abandoned');
  const old = new Date('2020-01-01T00:00:00Z');
  await fs.utimes(staged, old, old);
  assert.equal(await storage.cleanStaging({ apply: false, before: new Date() }), 1);
  assert.equal(await storage.cleanStaging({ apply: true, before: new Date() }), 1);
  await assert.rejects(fs.stat(staged), { code: 'ENOENT' });
});

test('OpenAI request contract and normalized usage', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.match(url, /^https:\/\/api\.openai\.com\/v1\/chat\/completions$/);
    assert.equal(init.headers.Authorization, 'Bearer fixture-key');
    assert.equal(init.redirect, 'error');
    const body = JSON.parse(init.body);
    assert.equal(body.response_format.type, 'json_object');
    assert.ok(body.max_completion_tokens > 0);
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
      usage: { prompt_tokens: 8, completion_tokens: 5, total_tokens: 13 },
    });
  });
  const provider = openai.create({ apiKey: 'fixture-key', model: openai.defaultModel, timeoutMs: 1000 });
  const result = await provider.complete({ system: 'Return JSON', user: 'Give ok' });
  assert.deepEqual(result, { text: '{"ok":true}', usage: { inputTokens: 8, outputTokens: 5, totalTokens: 13 } });
  assert.equal(fetch.mock.callCount(), 1);
});

test('Gemini keeps credentials outside the URL and retries one explicit transient response', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.match(url, /\/v1beta\/models\/gemini-2\.5-flash:generateContent$/);
    assert.equal(init.headers['x-goog-api-key'], 'fixture-key');
    assert.equal(JSON.parse(init.body).generationConfig.responseMimeType, 'application/json');
    if (fetch.mock.callCount() === 0) return new Response('fixture', { status: 503 });
    return Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: 'private' }, { text: '{}' }] } }],
      usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2, totalTokenCount: 7 },
    });
  });
  const result = await gemini.create({ apiKey: 'fixture-key', model: gemini.defaultModel, timeoutMs: 2000 })
    .complete({ system: 'Return JSON', user: 'Give ok' });
  assert.equal(result.text, '{}');
  assert.equal(result.usage.totalTokens, 7);
  assert.equal(fetch.mock.callCount(), 2);
});

test('provider quota errors are sanitized and do not retry', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('fixture-secret', { status: 429 }));
  const provider = openai.create({ apiKey: 'fixture-key', model: openai.defaultModel, timeoutMs: 1000 });
  await assert.rejects(provider.complete({ system: 'Return JSON', user: 'Give ok' }), (error) =>
    error.code === 'AI_QUOTA_EXCEEDED' && !error.message.includes('fixture-secret'));
  assert.equal(fetch.mock.callCount(), 1);
});

test('both adapters sanitize credential failures and malformed vendor envelopes', async (t) => {
  for (const adapter of [openai, gemini]) {
    const provider = adapter.create({ apiKey: 'fixture-key', model: adapter.defaultModel, timeoutMs: 1000 });
    let response = () => new Response('private fixture body', { status: 401 });
    const fetch = t.mock.method(globalThis, 'fetch', async () => response());
    const input = { system: 'Return JSON', user: 'Synthetic example', retry: false };
    await assert.rejects(provider.complete(input), /rejected its credentials or permissions/);
    response = () => new Response('private fixture body', { status: 200 });
    await assert.rejects(provider.complete(input), /returned an invalid response/);
    response = () => new Response('private fixture body', { status: 503 });
    await assert.rejects(provider.complete(input), /rejected the request/);
    assert.equal(fetch.mock.callCount(), 3);
    fetch.mock.restore();
  }
});

test('prompt and transport budgets bound expensive operations', async (t) => {
  const provider = openai.create({ apiKey: 'fixture-key', model: openai.defaultModel, timeoutMs: 10 });
  const fetch = t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    await delay(5000, undefined, { signal });
  });
  await assert.rejects(provider.complete({ system: 'JSON', user: 'a'.repeat(100_000) }), /context budget/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(provider.complete({ system: 'JSON', user: 'small', signal: controller.signal }), /canceled/);
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(provider.complete({ system: 'JSON', user: 'small' }), /timed out/);
  assert.equal(fetch.mock.callCount(), 1);
});

test('provider response bodies are capped before decoding', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('x'.repeat(256 * 1024 + 1)));
  const provider = openai.create({ apiKey: 'fixture-key', model: openai.defaultModel, timeoutMs: 1000 });
  await assert.rejects(provider.complete({ system: 'JSON', user: 'small' }), /size limit/);
});

after(() => fs.rm(process.env.UPLOAD_STORAGE_PATH, { recursive: true, force: true }));
