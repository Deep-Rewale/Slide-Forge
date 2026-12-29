import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

test('S3 protocol: signed writes, bounded reads, staging cleanup, and service failure', async (t) => {
  const objects = new Map();
  const requests = [];
  let unavailable = false;
  const server = http.createServer(async (req, res) => {
    const key = new URL(req.url, 'http://fixture.test').pathname;
    requests.push({ url: req.url, authorization: req.headers.authorization, acl: req.headers['x-amz-acl'] });
    if (unavailable) {
      res.writeHead(403).end();
    } else if (req.method === 'PUT') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      objects.set(key, Buffer.concat(chunks));
      res.end();
    } else if (req.method === 'GET' && objects.has(key)) {
      const object = objects.get(key);
      res.writeHead(200, { 'Content-Length': object.length }).end(object);
    } else if (req.method === 'HEAD' && key.startsWith('/private-fixture/visuals/')) {
      const object = objects.get(key);
      if (object) res.writeHead(200, { 'Content-Length': object.length }).end();
      else res.writeHead(404).end();
    } else if (req.method === 'DELETE') {
      objects.delete(key);
      res.writeHead(204).end();
    } else {
      res.end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'slideforge-s3-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  Object.assign(process.env, {
    NODE_ENV: 'test',
    STORAGE_PROVIDER: 's3',
    STORAGE_REGION: 'us-east-1',
    STORAGE_BUCKET: 'private-fixture',
    STORAGE_ACCESS_KEY: 'fixture-access',
    STORAGE_SECRET_KEY: 'fixture-secret',
    STORAGE_ENDPOINT: `http://127.0.0.1:${server.address().port}`,
    UPLOAD_STORAGE_PATH: root,
  });
  const storage = await import('../src/services/storageService.js');
  const temp = path.join(storage.stagingDir(), 'fixture.txt');
  await fs.writeFile(temp, 'source');
  const source = await storage.put(temp, 'fixture.txt');
  const generated = await storage.writeGenerated('fixture.pptx', Buffer.from('deck'));
  assert.equal(await storage.withLocalFile(source, 6, (file) => fs.readFile(file, 'utf8')), 'source');
  await assert.rejects(storage.withLocalFile(source, 4, () => assert.fail('oversize source reached the parser')));
  assert.deepEqual(await fs.readdir(storage.stagingDir()), []);
  assert.equal((await storage.read(generated, 8)).toString(), 'deck');
  const visual = await storage.writeVisual(`${'a'.repeat(24)}-${'b'.repeat(64)}.png`, Buffer.from('raster'));
  assert.equal(await storage.hasSize(visual, 6), true);
  assert.equal(await storage.hasSize(visual, 5), false);
  await assert.rejects(storage.read(visual, 5));
  assert.equal((await storage.read(visual, 6)).toString(), 'raster');
  await storage.remove(visual, { strict: true });
  assert.equal(await storage.hasSize(visual, 6), false);
  await storage.remove(generated, { strict: true });
  assert.equal(objects.size, 1);
  await storage.checkStorage();
  unavailable = true;
  await assert.rejects(storage.checkStorage());
  assert.ok(requests.every((req) => req.url.startsWith('/private-fixture') && req.acl === undefined
    && req.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=fixture-access/')));
});
