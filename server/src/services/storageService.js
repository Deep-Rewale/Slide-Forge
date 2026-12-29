import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { addAbortSignal, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import env from '../config/env.js';
import logger from '../utils/logger.js';

const root = path.resolve(env.upload.storagePath);
const config = env.storage;
const client = config.provider === 's3' ? new S3Client({
  region: config.region,
  endpoint: config.endpoint,
  forcePathStyle: Boolean(config.endpoint),
  credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  maxAttempts: 2,
}) : null;

export function ensureStorageLayout() {
  for (const dir of ['uploads', 'tmp', 'processed', 'generated', 'visuals']) {
    fs.mkdirSync(path.join(root, dir), { recursive: true, mode: 0o700 });
  }
  return root;
}
ensureStorageLayout();

export function stagingDir() {
  return path.join(root, 'tmp');
}

export function assertStorageKey(key) {
  if (typeof key !== 'string' || !/^(?:uploads\/[A-Za-z0-9_-]+\.[a-zA-Z0-9]+|generated\/[A-Za-z0-9_-]+\.pptx|visuals\/[a-f0-9]{24}-[a-f0-9]{64}\.(?:png|jpeg|webp))$/.test(key)) {
    throw new Error('Invalid storage key.');
  }
  return key;
}

export function resolve(key) {
  return path.join(root, assertStorageKey(key));
}

function send(Command, input = {}, signal = AbortSignal.timeout(30_000)) {
  return client.send(new Command({ Bucket: config.bucket, ...input }), { abortSignal: signal });
}

export async function put(sourcePath, name) {
  const key = assertStorageKey(`uploads/${name}`);
  if (client) {
    const { size } = await fsp.stat(sourcePath);
    await send(PutObjectCommand, { Key: key, Body: fs.createReadStream(sourcePath), ContentLength: size });
    await fsp.rm(sourcePath, { force: true }).catch((error) => logger.warn('storage.stage_cleanup_failed', error));
  } else {
    await fsp.rename(sourcePath, resolve(key));
  }
  return key;
}

async function writeBytes(key, bytes) {
  assertStorageKey(key);
  if (client) {
    await send(PutObjectCommand, { Key: key, Body: bytes, ContentLength: bytes.length });
  } else {
    const temp = path.join(stagingDir(), `${randomUUID()}.partial`);
    try {
      await fsp.writeFile(temp, bytes, { flag: 'wx', mode: 0o600 });
      await fsp.rename(temp, resolve(key));
    } finally {
      await fsp.rm(temp, { force: true });
    }
  }
  return key;
}

export const writeGenerated = (name, bytes) => writeBytes(`generated/${name}`, bytes);
export const writeVisual = (name, bytes) => writeBytes(`visuals/${name}`, bytes);

async function open(key, signal) {
  assertStorageKey(key);
  if (!client) return fs.createReadStream(resolve(key), { signal });
  const result = await send(GetObjectCommand, { Key: key }, signal);
  return addAbortSignal(signal, result.Body);
}

export async function read(key, maxBytes) {
  const stream = await open(key, AbortSignal.timeout(30_000));
  let bytes = 0;
  const chunks = [];
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new Error('Stored object exceeds its read limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}

export async function hasSize(key, expected) {
  assertStorageKey(key);
  try {
    if (client) return (await send(HeadObjectCommand, { Key: key })).ContentLength === expected;
    const info = await fsp.stat(resolve(key));
    return info.isFile() && info.size === expected;
  } catch (error) {
    if (['ENOENT', 'NotFound', 'NoSuchKey'].includes(error.code ?? error.name)) return false;
    throw error;
  }
}

export async function withLocalFile(key, maxBytes, callback) {
  if (!client) {
    const file = resolve(key);
    if ((await fsp.stat(file)).size > maxBytes) throw new Error('Stored object exceeds its read limit.');
    return callback(file);
  }
  const temp = path.join(stagingDir(), `${randomUUID()}.materialized`);
  const signal = AbortSignal.timeout(30_000);
  let bytes = 0;
  try {
    const stream = await open(key, signal);
    const limit = new Transform({
      transform(chunk, encoding, next) {
        bytes += chunk.length;
        if (bytes > maxBytes) return next(new Error('Stored object exceeds its read limit.'));
        return next(null, chunk);
      },
    });
    await pipeline(stream, limit, fs.createWriteStream(temp, { flags: 'wx', mode: 0o600 }), { signal });
    return await callback(temp);
  } finally {
    await fsp.rm(temp, { force: true });
  }
}

export async function remove(key, { strict = false } = {}) {
  if (!key) return;
  assertStorageKey(key);
  try {
    if (client) await send(DeleteObjectCommand, { Key: key });
    else await fsp.rm(resolve(key), { force: true });
  } catch (error) {
    if (strict) throw error;
    logger.warn('storage.delete_failed', { type: error.name });
  }
}

export async function* listStoredObjects() {
  for (const folder of ['uploads', 'generated', 'visuals']) {
    if (client) {
      let continuation;
      do {
        const page = await send(ListObjectsV2Command, { Prefix: `${folder}/`, ContinuationToken: continuation });
        for (const entry of page.Contents || []) yield { key: entry.Key, modifiedAt: entry.LastModified };
        continuation = page.NextContinuationToken;
      } while (continuation);
    } else {
      const directory = await fsp.opendir(path.join(root, folder));
      for await (const entry of directory) {
        if (!entry.isFile()) continue;
        const stat = await fsp.stat(path.join(root, folder, entry.name));
        yield { key: `${folder}/${entry.name}`, modifiedAt: stat.mtime };
      }
    }
  }
}

export async function cleanStaging({ apply, before }) {
  let candidates = 0;
  const directory = await fsp.opendir(stagingDir());
  for await (const entry of directory) {
    if (!entry.isFile() || !/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(entry.name)) continue;
    const file = path.join(stagingDir(), entry.name);
    const stat = await fsp.stat(file).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!stat || stat.mtime >= before) continue;
    candidates += 1;
    if (apply) await fsp.rm(file, { force: true });
  }
  return candidates;
}

export async function checkStorage() {
  await fsp.access(stagingDir(), fs.constants.R_OK | fs.constants.W_OK);
  if (client) await send(HeadBucketCommand, {}, AbortSignal.timeout(2_000));
  else {
    await fsp.access(path.join(root, 'uploads'), fs.constants.R_OK | fs.constants.W_OK);
    await fsp.access(path.join(root, 'generated'), fs.constants.R_OK | fs.constants.W_OK);
  }
}

export default { stagingDir, put, writeGenerated, writeVisual, remove, read, hasSize, withLocalFile };
