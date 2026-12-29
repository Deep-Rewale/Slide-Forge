import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { isIP } from 'node:net';
import { createRequire } from 'node:module';
import { isMainThread } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import logger from '../utils/logger.js';
import { GENERATION_LIMITS } from './constants.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(currentDir, '../..'); // .../server
const packageJson = JSON.parse(fs.readFileSync(path.join(serverRoot, 'package.json'), 'utf8'));

// Load server/.env once at boot. A missing file is fine — defaults apply.
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

/**
 * Parse a duration such as `30s`, `15m`, `12h` or `7d` into milliseconds.
 * Returns `fallback` for anything unparseable.
 */
function parseDurationMs(value, fallback) {
  if (!value) return fallback;
  const match = String(value).trim().match(/^(\d+)\s*(ms|s|m|h|d)?$/i);
  if (!match) return fallback;
  const amount = Number(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  const multipliers = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return amount * multipliers[unit];
}

/**
 * Resolve the JWT signing secret.
 * Production fails fast without one; development falls back to an ephemeral
 * random secret so the app boots safely without ever hard-coding a value.
 */
function resolveJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 32) return configured;

  if (isProduction) {
    throw new Error(
      'JWT_SECRET must be set to a random string of at least 32 characters in production. ' +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"',
    );
  }
  if (configured) {
    logger.warn('JWT_SECRET is shorter than 32 characters — using it anyway (development only).');
    return configured;
  }
  logger.warn('JWT_SECRET is not set — using an ephemeral development secret. Sessions reset on every restart.');
  return crypto.randomBytes(48).toString('hex');
}

const configuredMongoUri = process.env.MONGODB_URI?.trim();
const mongoUri = configuredMongoUri || 'mongodb://127.0.0.1:27017/slideforge';
try {
  if ((isProduction && !configuredMongoUri) || (isProduction && process.env.SLIDEFORGE_MEMORY_DB === '1')) {
    throw new Error();
  }
  // Use the driver's parser without making a connection or echoing credentials.
  if (isMainThread) {
    const { mongo } = createRequire(import.meta.url)('mongoose');
    new mongo.MongoClient(mongoUri);
  }
  if (isProduction && !/^mongodb(?:\+srv)?:\/\/[^/]+\/[a-zA-Z0-9_-]+(?:\?|$)/.test(mongoUri)) {
    throw new Error();
  }
} catch {
  throw new Error('MONGODB_URI must be a valid MongoDB connection string; production requires an explicit persistent database.');
}

const origins = (process.env.CORS_ORIGIN || (isProduction ? '' : 'http://localhost:5173'))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (origins.length === 0 || origins.some((origin) => {
  try {
    const url = new URL(origin);
    return url.origin !== origin || !(isProduction ? url.protocol === 'https:' : ['https:', 'http:'].includes(url.protocol));
  } catch {
    return true;
  }
})) {
  throw new Error('CORS_ORIGIN must list exact web origins, using HTTPS in production.');
}
const proxyIps = process.env.TRUST_PROXY?.split(',').map((entry) => entry.trim()).filter(Boolean) || [];
if (proxyIps.some((ip) => !isIP(ip))) throw new Error('TRUST_PROXY must list exact proxy IP addresses.');

function readGoogleOAuth() {
  const enabled = booleanEnv('GOOGLE_OAUTH_ENABLED');
  const allowNewUsers = booleanEnv('GOOGLE_OAUTH_ALLOW_NEW_USERS');
  if (!enabled) {
    return Object.freeze({ enabled, allowNewUsers, clientId: '', clientSecret: '', redirectUri: '', secure: isProduction });
  }
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || '';
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() || '';
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('Google OAuth requires GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET and GOOGLE_OAUTH_REDIRECT_URI.');
  }
  if (!/^[\w-]{1,200}\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw new Error('GOOGLE_OAUTH_CLIENT_ID must be a Google OAuth web client ID.');
  }
  if (!/^[\x21-\x7E]{1,512}$/.test(clientSecret)) {
    throw new Error('GOOGLE_OAUTH_CLIENT_SECRET must be a Google OAuth client secret.');
  }
  try {
    const url = new URL(redirectUri);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const secure = url.protocol === 'https:';
    if ((!secure && (isProduction || url.protocol !== 'http:' || !loopback))
      || redirectUri !== `${url.origin}/api/auth/google/callback` || !origins.includes(url.origin)) {
      throw new Error();
    }
    return Object.freeze({ enabled, allowNewUsers, clientId, clientSecret, redirectUri, origin: url.origin, secure });
  } catch {
    throw new Error('GOOGLE_OAUTH_REDIRECT_URI must be the exact /api/auth/google/callback URL on a configured CORS_ORIGIN (HTTPS except local loopback).');
  }
}

function booleanEnv(name) {
  const value = process.env[name]?.trim();
  if (!value || value === 'false') return false;
  if (value === 'true') return true;
  throw new Error(`${name} must be true or false.`);
}

const jwtDurationMs = parseDurationMs(process.env.JWT_EXPIRES_IN, 7 * 86_400_000);
if (!Number.isSafeInteger(jwtDurationMs) || jwtDurationMs < 1000 || jwtDurationMs > 30 * 86_400_000) {
  throw new Error('JWT_EXPIRES_IN must be between one second and 30 days.');
}
const storage = {
  provider: (process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase(),
  bucket: process.env.STORAGE_BUCKET?.trim(),
  region: process.env.STORAGE_REGION?.trim(),
  endpoint: process.env.STORAGE_ENDPOINT?.trim(),
  accessKey: process.env.STORAGE_ACCESS_KEY?.trim(),
  secretKey: process.env.STORAGE_SECRET_KEY?.trim(),
};
if (!['local', 's3'].includes(storage.provider)) throw new Error('STORAGE_PROVIDER must be local or s3.');
if (storage.provider === 's3') {
  if (!storage.bucket || !storage.region || !storage.accessKey || !storage.secretKey) {
    throw new Error('S3 storage requires STORAGE_BUCKET, STORAGE_REGION, STORAGE_ACCESS_KEY and STORAGE_SECRET_KEY.');
  }
  if (storage.endpoint) {
    try {
      const endpoint = new URL(storage.endpoint);
      if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash
        || !(endpoint.protocol === 'https:' || (!isProduction && endpoint.protocol === 'http:'))) throw new Error();
    } catch {
      throw new Error('STORAGE_ENDPOINT must be a service URL without credentials or query parameters; production requires HTTPS.');
    }
  }
}
if (isProduction && !process.env.UPLOAD_STORAGE_PATH?.trim()) {
  throw new Error('UPLOAD_STORAGE_PATH must be explicit in production.');
}
const aiProvider = (process.env.AI_PROVIDER || 'openai').trim().toLowerCase();
if (isProduction && aiProvider === 'mock') throw new Error('The mock AI provider is unavailable in production.');

const env = Object.freeze({
  app: {
    name: 'SlideForge',
    version: packageJson.version,
    env: nodeEnv,
    isProduction,
    port: Number(process.env.PORT) || 5000,
  },
  db: {
    uri: mongoUri,
  },
  jwt: {
    secret: resolveJwtSecret(),
    expiresIn: Math.floor(jwtDurationMs / 1000),
    maxAgeMs: jwtDurationMs,
    cookieName: 'slideforge_token',
    cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
    sameSite: 'lax',
  },
  googleOAuth: readGoogleOAuth(),
  cors: {
    origins,
  },
  storage,
  security: {
    proxyIps,
    bcryptRounds: 12,
    rateLimits: {
      windowMs: 15 * 60_000,
      apiMax: isProduction ? 300 : 2000,
      authMax: 25,
      // AI planning calls cost real money — throttle them harder than
      // ordinary API traffic.
      planningMax: isProduction ? 20 : 100,
      // PPTX generation is CPU-bound (render + ZIP + validation).
      generationMax: isProduction ? 60 : 300,
    },
  },
  upload: {
    maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_BYTES) || 20 * 1024 * 1024,
    maxFilesPerUpload: Number(process.env.MAX_FILES_PER_UPLOAD) || 10,
    // Storage root; relative paths resolve against the server directory.
    // Replace the local driver behind storageService to move to S3 later.
    storagePath: process.env.UPLOAD_STORAGE_PATH?.trim() || path.join(serverRoot, 'storage'),
  },
  ocr: {
    // Provider id for the OCR abstraction: tesseract | none
    provider: (process.env.OCR_PROVIDER || 'tesseract').toLowerCase(),
  },
  ai: {
    // Provider selection: openai | gemini | mock (mock is a deterministic
    // test double used by the smoke suite — never for real requests).
    provider: aiProvider,
    apiKey: process.env.AI_API_KEY?.trim() || '',
    openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
    // Optional model override; each provider has a default when unset.
    model: process.env.AI_MODEL?.trim() || '',
    // Per-request timeout for provider HTTP calls.
    requestTimeoutMs: Math.min(120_000, Math.max(1000, Number(process.env.AI_TIMEOUT_MS)
      || parseDurationMs(process.env.AI_TIMEOUT_MS, 60_000))),
  },
  /**
   * PPTX generation bounds (Phase 4). Defaults live in GENERATION_LIMITS;
   * these env vars let an operator tighten or loosen them per deployment
   * without touching code. Values fall back to the defaults when unset or
   * unparseable.
   */
  generation: {
    maxSlidesPerPresentation: intFromEnv(
      'MAX_SLIDES_PER_PRESENTATION',
      GENERATION_LIMITS.maxSlidesPerPresentation,
    ),
    maxTableRowsPerSlide: intFromEnv(
      'MAX_TABLE_ROWS_PER_SLIDE',
      GENERATION_LIMITS.maxTableRowsPerSlide,
    ),
    maxTableColumnsPerSlide: intFromEnv(
      'MAX_TABLE_COLUMNS_PER_SLIDE',
      GENERATION_LIMITS.maxTableColumnsPerSlide,
    ),
    maxImagesPerSlide: intFromEnv('MAX_IMAGES_PER_SLIDE', GENERATION_LIMITS.maxImagesPerSlide),
    maxGenerationFileSize: intFromEnv(
      'MAX_GENERATION_FILE_SIZE',
      GENERATION_LIMITS.maxGenerationFileSize,
    ),
  },
});

/** Parse a positive integer env var, falling back to `fallback`. */
function intFromEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const value = Number.parseInt(String(raw), 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export default env;
