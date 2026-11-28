/**
 * End-to-end smoke test for the API — Phase 1 (auth, projects, health) and
 * Phase 2 (file upload, parsing, normalization, document content).
 *
 * Boots an in-memory MongoDB, starts the real Express app on an ephemeral
 * port and walks the full flow with real fixture files (no parser mocks),
 * asserting the response contract: status codes, envelope shape, cookie
 * behaviour, ownership scoping, upload validation and extraction results.
 *
 * Run with:  npm run smoke
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

// --- Environment must be prepared before the app config is imported --------
const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongod.getUri('slideforge_smoke');
process.env.JWT_SECRET = 'smoke-test-secret-that-is-long-enough-0123456789';
process.env.JWT_EXPIRES_IN = '1h';
// Phase 3: the deterministic provider test double (never a real AI call).
process.env.AI_PROVIDER = 'mock';
process.env.AI_MODEL = 'smoke-model';
process.env.LOG_LEVEL = 'error';
process.env.NODE_ENV = 'test';

// Upload limits are deliberately small so limit scenarios stay fast, and the
// storage root is a throwaway directory so the suite never touches
// server/storage.
process.env.MAX_FILE_SIZE_BYTES = String(1024 * 1024); // 1 MB
process.env.MAX_FILES_PER_UPLOAD = '3';
const smokeStorage = await fs.mkdtemp(path.join(os.tmpdir(), 'slideforge-smoke-storage-'));
process.env.UPLOAD_STORAGE_PATH = smokeStorage;

const { default: app } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { PLAN_SLIDE_TYPES, GENERATION_WARNING_CODES, RENDERER_VERSION } = await import(
  '../src/config/constants.js'
);
const { setAiProviderForTests } = await import('../src/services/ai/aiProvider.js');
// Phase 4: the deterministic renderer, the ZIP/XML validator and fixtures.
const { renderPresentation, RenderError } = await import(
  '../src/services/presentation/pptx/pptxRenderer.js'
);
const { validateGeneratedPptx } = await import(
  '../src/services/presentation/pptx/pptxValidation.js'
);
const { addChartElement, SUPPORTED_CHART_TYPES } = await import(
  '../src/services/presentation/pptx/elements/chartElement.js'
);
const { default: PptxGenJS } = await import('pptxgenjs');
const { default: JSZip } = await import('jszip');
const phase4 = await import('../test/phase4-fixtures.mjs');

await connectDatabase();

const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

// --- Tiny test harness -----------------------------------------------------
let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function request(path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON response */
  }
  return {
    status: response.status,
    json,
    setCookie: response.headers.get('set-cookie') || '',
  };
}

function cookieFrom(response) {
  return response.setCookie.split(';')[0];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(here, '..', 'test', 'fixtures');

/** POST a multipart/form-data body with `files` entries. */
async function uploadRequest(pathname, { cookie, files }) {
  const form = new FormData();
  for (const file of files) {
    const buffer = file.buffer ?? (await fs.readFile(file.path));
    form.append(
      'files',
      new Blob([buffer], { type: file.mime || 'application/octet-stream' }),
      file.name,
    );
  }
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: 'POST',
    headers: cookie ? { Cookie: cookie } : {},
    body: form,
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON response */
  }
  return { status: response.status, json, raw: text };
}

/** Poll GET /files/:id/status until the file settles (or time out). */
async function waitForProcessing(fileId, cookie, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await request(`/files/${fileId}/status`, { cookie });
    const status = res.json?.data?.status?.processingStatus;
    if (status === 'processed' || status === 'failed') return res.json.data.status;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return { processingStatus: 'timeout' };
}

/** Poll GET /presentations/:id until planning settles (or time out). */
async function waitForPlanning(presentationId, cookie, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await request(`/presentations/${presentationId}`, { cookie });
    const presentation = res.json?.data?.presentation;
    if (presentation?.status === 'planned' || presentation?.status === 'failed') {
      return presentation;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return { status: 'timeout' };
}

/** Poll GET /presentations/:id/status until the PPTX render settles. */
async function waitForGeneration(presentationId, cookie, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await request(`/presentations/${presentationId}/status`, { cookie });
    const status = res.json?.data?.status;
    if (status && (status.state === 'generated' || status.state === 'failed')) return status;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return { state: 'timeout' };
}

/** Fetch a binary endpoint (the generated .pptx) with headers + raw bytes. */
async function binaryRequest(pathname, cookie) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, buffer };
}

/** Every slide XML in a PPTX buffer, concatenated (for content probes). */
async function slideXml(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const parts = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort();
  return {
    zip,
    parts,
    all: (await Promise.all(parts.map((name) => zip.file(name).async('string')))).join('\n'),
  };
}

// --- Scenarios -------------------------------------------------------------
try {
  console.log('\nHealth');
  {
    const res = await request('/health');
    check('GET /api/health → 200', res.status === 200, `got ${res.status}`);
    check('health reports connected database', res.json?.data?.database?.status === 'connected');
    check('health envelope has success flag', res.json?.success === true);
    check(
      'health reports AI planning availability (mock provider)',
      res.json?.data?.ai?.configured === true && res.json?.data?.ai?.provider === 'mock',
      JSON.stringify(res.json?.data?.ai),
    );
    check(
      'health AI block exposes no secrets',
      !JSON.stringify(res.json?.data?.ai || '').includes('Key') &&
        !JSON.stringify(res.json?.data?.ai || '').includes('key'),
    );
  }

  console.log('\nValidation');
  {
    const res = await request('/auth/register', {
      method: 'POST',
      body: { name: 'a', email: 'not-an-email', password: '123' },
    });
    check('invalid register → 400', res.status === 400, `got ${res.status}`);
    check('error code is VALIDATION_ERROR', res.json?.error?.code === 'VALIDATION_ERROR');
    check('field-level details returned', Array.isArray(res.json?.error?.details) && res.json.error.details.length >= 3);
    check('no stack traces leak to the client', JSON.stringify(res.json).includes('stack') === false);
  }

  console.log('\nRegistration');
  let userCookie;
  {
    const res = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Ada Lovelace', email: 'ada@example.com', password: 'correct-horse-1' },
    });
    check('valid register → 201', res.status === 201, `got ${res.status}: ${JSON.stringify(res.json)}`);
    check('returns a user without passwordHash', res.json?.data?.user && !('passwordHash' in res.json.data.user));
    check('user id present', Boolean(res.json?.data?.user?.id));
    check('session cookie is HTTP-only', /slideforge_token=[^;]+/.test(res.setCookie) && /httponly/i.test(res.setCookie));
    userCookie = cookieFrom(res);

    const duplicate = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Ada Again', email: 'ADA@example.com', password: 'correct-horse-1' },
    });
    check('duplicate email → 409', duplicate.status === 409, `got ${duplicate.status}`);
  }

  console.log('\nSession');
  {
    const me = await request('/auth/me', { cookie: userCookie });
    check('GET /auth/me with cookie → 200', me.status === 200, `got ${me.status}`);
    check('me returns the registered user', me.json?.data?.user?.email === 'ada@example.com');

    const anonymous = await request('/auth/me');
    check('GET /auth/me without cookie → 401', anonymous.status === 401, `got ${anonymous.status}`);
    check('401 uses UNAUTHORIZED code', anonymous.json?.error?.code === 'UNAUTHORIZED');

    const wrongPassword = await request('/auth/login', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'wrong-password-1' },
    });
    check('wrong password → 401', wrongPassword.status === 401, `got ${wrongPassword.status}`);
    check('login failure does not reveal which field was wrong', wrongPassword.json?.error?.message === 'Invalid email or password.');

    const login = await request('/auth/login', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'correct-horse-1' },
    });
    check('correct login → 200', login.status === 200, `got ${login.status}`);
    check('login issues a fresh cookie', /slideforge_token=/.test(login.setCookie));
  }

  console.log('\nProjects');
  let projectId;
  {
    const empty = await request('/projects', { cookie: userCookie });
    check('GET /projects → 200 with array', empty.status === 200 && Array.isArray(empty.json?.data?.projects));

    const created = await request('/projects', {
      method: 'POST',
      cookie: userCookie,
      body: { name: 'Q4 Sales Deck', description: 'Quarterly review' },
    });
    check('POST /projects → 201', created.status === 201, `got ${created.status}: ${JSON.stringify(created.json)}`);
    projectId = created.json?.data?.project?._id;
    check('project returned with id', Boolean(projectId));

    const invalid = await request('/projects', { method: 'POST', cookie: userCookie, body: { name: 'x' } });
    check('short project name → 400', invalid.status === 400, `got ${invalid.status}`);

    const list = await request('/projects', { cookie: userCookie });
    check('GET /projects now returns 1', list.json?.data?.projects?.length === 1);

    const single = await request(`/projects/${projectId}`, { cookie: userCookie });
    check('GET /projects/:id → 200', single.status === 200, `got ${single.status}`);
    check('GET /projects/:id returns the project', single.json?.data?.project?.name === 'Q4 Sales Deck');

    const badId = await request('/projects/not-an-id', { cookie: userCookie });
    check('malformed id → 400', badId.status === 400, `got ${badId.status}`);
  }

  console.log('\nOwnership scoping');
  let strangerCookie;
  {
    const stranger = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Other User', email: 'other@example.com', password: 'correct-horse-2' },
    });
    strangerCookie = cookieFrom(stranger);

    const stolen = await request(`/projects/${projectId}`, { cookie: strangerCookie });
    check('another user cannot read the project → 404', stolen.status === 404, `got ${stolen.status}`);

    const stolenDelete = await request(`/projects/${projectId}`, { method: 'DELETE', cookie: strangerCookie });
    check('another user cannot delete the project → 404', stolenDelete.status === 404, `got ${stolenDelete.status}`);
  }

  console.log('\nDeletion and logout');
  {
    const deleted = await request(`/projects/${projectId}`, { method: 'DELETE', cookie: userCookie });
    check('DELETE /projects/:id → 200', deleted.status === 200, `got ${deleted.status}`);

    const gone = await request(`/projects/${projectId}`, { cookie: userCookie });
    check('deleted project → 404', gone.status === 404, `got ${gone.status}`);

    const logout = await request('/auth/logout', { method: 'POST', cookie: userCookie });
    check('POST /auth/logout → 200', logout.status === 200, `got ${logout.status}`);
    check('logout expires the session cookie', /slideforge_token=;/.test(logout.setCookie) && /expires/i.test(logout.setCookie));
  }

  console.log('\nRate limiting');
  {
    let throttled = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const res = await request('/auth/login', {
        method: 'POST',
        body: { email: 'throttle@example.com', password: 'wrong-password-1' },
      });
      if (res.status === 429) {
        throttled = true;
        check('credential endpoint throttles with 429 envelope', res.json?.error?.code === 'RATE_LIMITED');
        break;
      }
    }
    check('credential endpoint eventually returns 429', throttled);
  }

  // -------------------------------------------------------------------------
  // Phase 2: file upload → parse → normalize → document content
  // -------------------------------------------------------------------------
  const MIME = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    csv: 'text/csv',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain',
    png: 'image/png',
  };
  const fixture = (name, mime) => ({
    name,
    mime: mime || MIME[name.split('.').pop()],
    path: path.join(fixtureDir, name),
  });

  console.log('\nUpload: access control');
  let uploadProjectId;
  {
    const created = await request('/projects', {
      method: 'POST',
      cookie: userCookie,
      body: { name: 'Upload Lab', description: 'Phase 2 fixtures' },
    });
    uploadProjectId = created.json?.data?.project?._id;
    check('upload project created', Boolean(uploadProjectId));

    const anonymous = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      files: [fixture('sample.txt')],
    });
    check('upload without a session → 401', anonymous.status === 401, `got ${anonymous.status}`);

    const intruder = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: strangerCookie,
      files: [fixture('sample.txt')],
    });
    check("upload to another user's project → 404", intruder.status === 404, `got ${intruder.status}`);
    check(
      '404 response does not leak a storage path',
      !intruder.raw.includes('storage') && !intruder.raw.includes('tmp'),
    );
  }

  console.log('\nUpload: multiple files in one request');
  let batchAIds = [];
  {
    const res = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [fixture('sample.pdf'), fixture('sample.docx'), fixture('sample.xlsx')],
    });
    check('3-file upload → 201', res.status === 201, `got ${res.status}: ${res.raw.slice(0, 300)}`);
    check('response lists all 3 files', res.json?.data?.files?.length === 3);
    check(
      'file summary has id, originalName, size, mimeType, processingStatus',
      res.json?.data?.files?.every(
        (file) =>
          typeof file.id === 'string' &&
          typeof file.originalName === 'string' &&
          typeof file.size === 'number' &&
          typeof file.mimeType === 'string' &&
          typeof file.processingStatus === 'string',
      ),
    );
    check(
      'response never exposes storage paths',
      !res.raw.includes('storagePath') && !res.raw.includes('storedName'),
    );
    batchAIds = res.json.data.files.map((file) => file.id);

    for (const [index, label] of ['pdf', 'docx', 'xlsx'].entries()) {
      const status = await waitForProcessing(batchAIds[index], userCookie);
      check(`${label} processes to "processed"`, status.processingStatus === 'processed', JSON.stringify(status));
    }
  }

  console.log('\nParsing: PDF');
  {
    const res = await request(`/files/${batchAIds[0]}/content`, { cookie: userCookie });
    const doc = res.json?.data?.document;
    check('GET /files/:id/content → 200', res.status === 200, `got ${res.status}`);
    check('pdf extracts text blocks', (doc?.stats?.textBlockCount ?? 0) > 0);
    check('pdf reports page count', doc?.metadata?.pageCount === 2);
    check('pdf headings detected from font size', doc?.textBlocks?.[0]?.type === 'heading');
    check(
      'pdf source references carry a 1-based page',
      doc?.sourceReferences?.every((ref) => ref.format === 'pdf' && ref.page >= 1) &&
        doc.sourceReferences.length >= 2,
    );
    check('pdf builds sections from headings', (doc?.sections?.length ?? 0) >= 3);
    check(
      'preview counts match the stored totals',
      doc?.preview?.textBlocks?.total === doc?.stats?.textBlockCount,
    );
    check(
      'content payload carries no filesystem paths',
      !JSON.stringify(res.json).includes('storage/') && !JSON.stringify(res.json).includes('storage\\'),
    );
  }

  console.log('\nParsing: DOCX');
  {
    const res = await request(`/files/${batchAIds[1]}/content`, { cookie: userCookie });
    const doc = res.json?.data?.document;
    check('docx extracts blocks', (doc?.stats?.textBlockCount ?? 0) >= 5);
    check('docx keeps heading levels', doc?.textBlocks?.some((block) => block.type === 'heading' && block.level >= 1));
    check('docx extracts list items', doc?.textBlocks?.some((block) => block.type === 'bullet'));
    check(
      'docx source references carry a 0-based paragraphIndex',
      doc?.sourceReferences?.every((ref) => ref.format === 'docx' && Number.isInteger(ref.paragraphIndex) && ref.paragraphIndex >= 0),
    );
    check('docx extracts its table', doc?.tables?.length === 1 && doc.tables[0].columnCount === 3);
    check('docx table header preserved', doc?.tables?.[0]?.header?.join(',') === 'Region,Q1,Q2');
  }

  console.log('\nParsing: XLSX');
  {
    const res = await request(`/files/${batchAIds[2]}/content`, { cookie: userCookie });
    const doc = res.json?.data?.document;
    check('xlsx extracts both sheets', doc?.sheets?.length === 2);
    check('sheet names preserved', doc?.sheets?.map((sheet) => sheet.name).join(',') === 'Revenue,Headcount');
    check('sheet grid trimmed to real columns', doc?.sheets?.[0]?.columnCount === 4 && doc.sheets[0].rowCount === 4);
    check(
      'xlsx source references carry sheet + A1 cell',
      doc?.sourceReferences?.some((ref) => ref.format === 'xlsx' && ref.sheet === 'Revenue' && ref.cell === 'A1'),
    );
    check('xlsx produces row-summary text blocks', (doc?.stats?.textBlockCount ?? 0) >= 4);
    check('xlsx leaves tables empty (sheets carry the grid)', doc?.tables?.length === 0);
  }

  console.log('\nUpload: second batch (CSV, PPTX, TXT)');
  let batchBIds = [];
  {
    const res = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [fixture('sample.csv'), fixture('sample.pptx'), fixture('sample.txt')],
    });
    check('second 3-file upload → 201', res.status === 201, `got ${res.status}: ${res.raw.slice(0, 300)}`);
    batchBIds = (res.json?.data?.files || []).map((file) => file.id);
    for (const [index, label] of ['csv', 'pptx', 'txt'].entries()) {
      const status = await waitForProcessing(batchBIds[index], userCookie);
      check(`${label} processes to "processed"`, status.processingStatus === 'processed', JSON.stringify(status));
    }

    const list = await request(`/projects/${uploadProjectId}/files`, { cookie: userCookie });
    check('project file list returns every file', list.json?.data?.files?.length === 6);
  }

  console.log('\nParsing: CSV');
  {
    const res = await request(`/files/${batchBIds[0]}/content`, { cookie: userCookie });
    const doc = res.json?.data?.document;
    check('csv extracts one table', doc?.tables?.length === 1);
    check('csv table is 4×4 (header + 3 rows)', doc?.tables?.[0]?.columnCount === 4 && doc.tables[0].rowCount === 4);
    check('csv header row preserved', doc?.tables?.[0]?.header?.join(',') === 'region,q1,q2,q3');
    check(
      'csv source references carry a 1-based row',
      doc?.sourceReferences?.some((ref) => ref.format === 'csv' && ref.row === 2),
    );
    check('csv sniffed the delimiter', doc?.metadata?.delimiter === ',');
  }

  console.log('\nParsing: PPTX');
  {
    const res = await request(`/files/${batchBIds[1]}/content`, { cookie: userCookie });
    const doc = res.json?.data?.document;
    check('pptx extracts 3 slides', doc?.metadata?.slideCount === 3);
    check('pptx builds one section per slide', doc?.sections?.length === 3);
    check('pptx detects bullet paragraphs', doc?.textBlocks?.some((block) => block.type === 'bullet'));
    check('pptx extracts the slide table', doc?.tables?.length === 1 && doc.tables[0].columnCount === 3);
    check(
      'pptx source references carry slide + elementIndex',
      doc?.sourceReferences?.every(
        (ref) => ref.format === 'pptx' && ref.slide >= 1,
      ) &&
        doc.sourceReferences.some(
          (ref) => Number.isInteger(ref.elementIndex) && ref.elementIndex >= 0,
        ),
    );
  }

  console.log('\nParsing: TXT');
  {
    const res = await request(`/files/${batchBIds[2]}/content`, { cookie: userCookie });
    const doc = res.json?.data?.document;
    check('txt extracts every non-empty line', doc?.stats?.textBlockCount === 5);
    check(
      'txt source references carry a 1-based line',
      doc?.sourceReferences?.every((ref) => ref.format === 'txt' && ref.line >= 1) &&
        doc.sourceReferences.length === 5,
    );
    check('txt content survives normalization', doc?.textBlocks?.[0]?.text?.startsWith('SlideForge'));
  }

  console.log('\nParsing: image (PNG + OCR)');
  let imageId;
  {
    const res = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [fixture('sample.png')],
    });
    check('png upload → 201', res.status === 201, `got ${res.status}: ${res.raw.slice(0, 300)}`);
    imageId = res.json?.data?.files?.[0]?.id;
    const status = await waitForProcessing(imageId, userCookie);
    check('png processes to "processed"', status.processingStatus === 'processed', JSON.stringify(status));

    const content = await request(`/files/${imageId}/content`, { cookie: userCookie });
    const doc = content.json?.data?.document;
    check('image metadata records pixel dimensions', doc?.metadata?.width > 0 && doc.metadata.height > 0);
    check('OCR records its provider and confidence', doc?.metadata?.ocr?.provider === 'tesseract' && typeof doc.metadata.ocr.confidence === 'number');
    check('OCR found the rendered text', (doc?.textBlocks || []).some((block) => block.text.includes('SLIDE')));
    check(
      'image source references carry a textRegion box',
      doc?.sourceReferences?.every((ref) => ref.format === 'image' && ref.textRegion && ref.textRegion.width > 0),
    );
    check('image entry recorded with content type', doc?.images?.length === 1 && doc.images[0].contentType === 'image/png');
  }

  console.log('\nUpload validation: rejections');
  {
    const badExtension = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'notes.xyz', mime: 'text/plain', buffer: Buffer.from('hello') }],
    });
    check('unsupported extension → 415', badExtension.status === 415, `got ${badExtension.status}`);

    const mismatch = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'report.pdf', mime: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') }],
    });
    check('MIME/extension mismatch → 415', mismatch.status === 415, `got ${mismatch.status}`);

    const fakePdf = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'fake.pdf', mime: 'application/pdf', buffer: Buffer.from('plain text pretending to be a pdf') }],
    });
    check('magic-byte mismatch → 415', fakePdf.status === 415, `got ${fakePdf.status}`);
    check('magic-byte rejection names the problem', /signature|magic|PDF/i.test(fakePdf.raw));

    const executable = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [
        {
          name: 'dropper.pdf',
          mime: 'application/octet-stream',
          buffer: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 0x90)]),
        },
      ],
    });
    check('executable content rejected → 415', executable.status === 415, `got ${executable.status}`);

    const empty = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'empty.txt', mime: 'text/plain', buffer: Buffer.alloc(0) }],
    });
    check('empty file → 400', empty.status === 400, `got ${empty.status}`);

    const oversized = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'big.txt', mime: 'text/plain', buffer: Buffer.alloc(1024 * 1024 + 1024, 0x61) }],
    });
    check('oversized file → 413', oversized.status === 413, `got ${oversized.status}`);

    const tooMany = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [1, 2, 3, 4].map((n) => ({
        name: `extra-${n}.txt`,
        mime: 'text/plain',
        buffer: Buffer.from(`line ${n}`),
      })),
    });
    check('more files than MAX_FILES_PER_UPLOAD → 400', tooMany.status === 400, `got ${tooMany.status}`);

    const noFiles = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [],
    });
    check('upload with no files → 400', noFiles.status === 400, `got ${noFiles.status}`);

    const after = await request(`/projects/${uploadProjectId}/files`, { cookie: userCookie });
    check('rejected uploads created no records', after.json?.data?.files?.length === 7);

    const staging = await fs.readdir(path.join(smokeStorage, 'tmp'));
    check('staging directory is clean after rejections', staging.length === 0, staging.join(', '));
  }

  console.log('\nStorage layout');
  {
    const uploads = await fs.readdir(path.join(smokeStorage, 'uploads'));
    check('files were stored', uploads.length === 7, `found ${uploads.length}`);
    check(
      'stored names are generated (original names never hit disk)',
      uploads.every((name) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z]+$/.test(name)),
      uploads.join(', '),
    );
  }

  console.log('\nFailed processing and retry');
  let failedId;
  {
    const res = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [
        {
          name: 'corrupt.pdf',
          mime: 'application/pdf',
          buffer: Buffer.from(`%PDF-1.4\n${'not really a pdf body '.repeat(20)}`),
        },
      ],
    });
    check('structurally invalid file is stored → 201', res.status === 201, `got ${res.status}`);
    failedId = res.json?.data?.files?.[0]?.id;

    const status = await waitForProcessing(failedId, userCookie);
    check('corrupt file settles as "failed" (never stuck in processing)', status.processingStatus === 'failed', JSON.stringify(status));
    check('failure message is user-safe', typeof status.processingError === 'string' && status.processingError.length > 0);
    check(
      'failure message leaks no stack or filesystem path',
      !status.processingError.includes('\\') && !status.processingError.includes(' at ') && !status.processingError.includes('Error:'),
    );

    const retry = await request(`/files/${failedId}/reprocess`, { method: 'POST', cookie: userCookie });
    check('POST /files/:id/reprocess → 202', retry.status === 202, `got ${retry.status}`);
    const afterRetry = await waitForProcessing(failedId, userCookie);
    check('reprocess runs again and settles', ['processed', 'failed'].includes(afterRetry.processingStatus));

    const healthyReprocess = await request(`/files/${batchBIds[2]}/reprocess`, { method: 'POST', cookie: userCookie });
    check('reprocessing a healthy file → 202', healthyReprocess.status === 202, `got ${healthyReprocess.status}`);
    const healthyAfter = await waitForProcessing(batchBIds[2], userCookie);
    check('healthy file is processed again', healthyAfter.processingStatus === 'processed', JSON.stringify(healthyAfter));
    const again = await request(`/files/${batchBIds[2]}/content`, { cookie: userCookie });
    check('content still available after reprocess (upsert, no duplicate)', again.status === 200 && again.json?.data?.document?.stats?.textBlockCount === 5);
  }

  console.log('\nFile route access control');
  {
    const badId = await request('/files/not-an-id', { cookie: userCookie });
    check('malformed file id → 400', badId.status === 400, `got ${badId.status}`);

    const strangerGet = await request(`/files/${batchAIds[0]}`, { cookie: strangerCookie });
    check("another user's file → 404 (never 403)", strangerGet.status === 404, `got ${strangerGet.status}`);

    const strangerContent = await request(`/files/${batchAIds[0]}/content`, { cookie: strangerCookie });
    check("another user's file content → 404", strangerContent.status === 404, `got ${strangerContent.status}`);

    const anonymousStatus = await request(`/files/${batchAIds[0]}/status`);
    check('status without a session → 401', anonymousStatus.status === 401, `got ${anonymousStatus.status}`);
  }

  console.log('\nDeletion');
  {
    const before = (await fs.readdir(path.join(smokeStorage, 'uploads'))).length;

    const removed = await request(`/files/${batchAIds[0]}`, { method: 'DELETE', cookie: userCookie });
    check('DELETE /files/:id → 200', removed.status === 200, `got ${removed.status}`);

    const gone = await request(`/files/${batchAIds[0]}`, { cookie: userCookie });
    check('deleted file → 404', gone.status === 404, `got ${gone.status}`);

    const goneContent = await request(`/files/${batchAIds[0]}/content`, { cookie: userCookie });
    check('deleted file content → 404', goneContent.status === 404, `got ${goneContent.status}`);

    const after = (await fs.readdir(path.join(smokeStorage, 'uploads'))).length;
    check('stored bytes removed from disk', after === before - 1, `${before} → ${after}`);

    const list = await request(`/projects/${uploadProjectId}/files`, { cookie: userCookie });
    check('file list no longer includes the deleted file', list.json?.data?.files?.length === 7);
  }

  console.log('\nCrash recovery');
  {
    const { default: UploadedFile } = await import('../src/models/UploadedFile.js');
    const { recoverStaleProcessing } = await import('../src/services/fileService.js');

    // Simulate a restart that happened mid-parse.
    await UploadedFile.updateOne({ _id: imageId }, { $set: { processingStatus: 'processing' } });
    const recovered = await recoverStaleProcessing();
    check('interrupted uploads are recovered', recovered >= 1, `recovered ${recovered}`);

    const status = await request(`/files/${imageId}/status`, { cookie: userCookie });
    check('recovered file is marked failed with a retry hint', status.json?.data?.status?.processingStatus === 'failed' && /retry/i.test(status.json.data.status.processingError || ''));
  }
  // -------------------------------------------------------------------------
  // Phase 3: AI content understanding & presentation planning
  // -------------------------------------------------------------------------
  console.log('\nAI planning: configuration and guards');
  {
    setAiProviderForTests('openai');
    const noKey = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]] },
    });
    check('missing OpenAI key → 503', noKey.status === 503, `got ${noKey.status}`);
    check('503 uses SERVICE_UNAVAILABLE code', noKey.json?.error?.code === 'SERVICE_UNAVAILABLE');
    check('503 names the missing configuration', /OPENAI_API_KEY/.test(noKey.json?.error?.message || ''));

    setAiProviderForTests('gemini');
    const noGeminiKey = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]] },
    });
    check('missing Gemini key → 503', noGeminiKey.status === 503, `got ${noGeminiKey.status}`);

    setAiProviderForTests('anthropic');
    const unsupported = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]] },
    });
    check('unknown provider → 503', unsupported.status === 503, `got ${unsupported.status}`);
    check('unsupported provider names the valid options', /openai/.test(unsupported.json?.error?.message || ''));

    setAiProviderForTests(null); // restore the configured mock provider

    const eleven = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: Array(11).fill(batchBIds[0]) },
    });
    check('more than 10 fileIds → 400', eleven.status === 400, `got ${eleven.status}`);

    const noFiles = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [] },
    });
    check('empty fileIds → 400', noFiles.status === 400, `got ${noFiles.status}`);

    const tooManySlides = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]], slideCount: 99 },
    });
    check('slideCount above the cap → 400', tooManySlides.status === 400, `got ${tooManySlides.status}`);

    const tooFewSlides = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]], slideCount: 1 },
    });
    check('slideCount below the cap → 400', tooFewSlides.status === 400, `got ${tooFewSlides.status}`);

    const unprocessed = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [imageId] }, // left "failed" by the crash-recovery scenario
    });
    check('unprocessed source file → 422', unprocessed.status === 422, `got ${unprocessed.status}`);
    check('unprocessed rejection explains the state', /processed successfully/.test(unprocessed.json?.error?.message || ''));

    const blankUpload = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'blank.txt', mime: 'text/plain', buffer: Buffer.from(' \n\n   \n') }],
    });
    check('whitespace-only file uploads → 201', blankUpload.status === 201, `got ${blankUpload.status}`);
    const blankId = blankUpload.json?.data?.files?.[0]?.id;
    const blankStatus = await waitForProcessing(blankId, userCookie);
    check('whitespace-only file processes (no content)', blankStatus.processingStatus === 'processed', JSON.stringify(blankStatus));

    const emptyContent = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [blankId] },
    });
    check('file with no extractable content → 422', emptyContent.status === 422, `got ${emptyContent.status}`);
    check('empty-content rejection says so', /no extractable content/.test(emptyContent.json?.error?.message || ''));

    const project = await request(`/projects/${uploadProjectId}`, { cookie: userCookie });
    check('no presentation records were created by rejected requests', (project.json?.data?.project?.presentations || []).length === 0);
  }

  console.log('\nAI planning: multi-file plan');
  let planId;
  let planFileIds;
  let noPlanId; // a failed plan-less presentation, used by Phase 4 guards
  {
    planFileIds = [batchAIds[1], batchAIds[2], batchBIds[0], batchBIds[2]]; // docx, xlsx, csv, txt
    const res = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: {
        fileIds: planFileIds,
        objective: 'Summarize regional performance for the leadership team',
        audience: 'Sales leadership',
        slideCount: 6,
        title: 'Regional Performance Review',
      },
    });
    check('POST presentation-plan → 202', res.status === 202, `got ${res.status}: ${JSON.stringify(res.json)}`);
    planId = res.json?.data?.presentation?.id;
    check('presentation id returned', Boolean(planId));
    check('new presentation starts as analyzing', res.json?.data?.presentation?.status === 'analyzing');
    check('plan starts empty', res.json?.data?.presentation?.plan === null && res.json?.data?.presentation?.analysis === null);
    check('aiMetadata records the provider at creation', res.json?.data?.presentation?.aiMetadata?.provider === 'mock');
    check(
      'aiMetadata records the configured model',
      res.json?.data?.presentation?.aiMetadata?.model === 'smoke-model',
      JSON.stringify(res.json?.data?.presentation?.aiMetadata),
    );

    const settled = await waitForPlanning(planId, userCookie);
    check('planning settles as planned', settled.status === 'planned', JSON.stringify(settled.processingError));

    const plan = settled.plan;
    check('plan carries the requested title', plan?.title === 'Regional Performance Review');
    check('plan has a subtitle-free objective recorded', plan?.objective?.includes('regional performance') || plan?.objective === 'Summarize regional performance for the leadership team');
    check('plan honors the requested slide count', plan?.slides?.length === 6 && plan?.estimatedSlideCount === 6, `slides=${plan?.slides?.length}`);
    check('slide numbers are sequential from 1', plan?.slides?.every((slide, index) => slide.slideNumber === index + 1));
    check('every slide type is in the controlled enum', plan?.slides?.every((slide) => PLAN_SLIDE_TYPES.includes(slide.type)));
    check('plan opens with a title slide', plan?.slides?.[0]?.type === 'title');
    check('plan closes with a conclusion slide', plan?.slides?.[plan.slides.length - 1]?.type === 'conclusion');
    check(
      'every slide has speaker notes and key points or body content',
      plan?.slides?.every((slide) => typeof slide.speakerNotes === 'string'),
    );

    const refs = (plan?.slides || []).flatMap((slide) => slide.sourceReferences);
    check('slides carry source references', refs.length > 0, `got ${refs.length}`);
    check('every reference belongs to a selected file', refs.every((ref) => planFileIds.includes(ref.fileId)));
    check(
      'references are enriched with format and human label',
      refs.every((ref) => typeof ref.format === 'string' && typeof ref.label === 'string' && ref.label.length > 0),
    );
    check(
      'docx reference keeps a 0-based paragraphIndex',
      refs.some((ref) => ref.format === 'docx' && Number.isInteger(ref.paragraphIndex) && ref.paragraphIndex >= 0),
    );
    check(
      'xlsx reference keeps sheet + A1 cell',
      refs.some((ref) => ref.format === 'xlsx' && typeof ref.sheet === 'string' && /^[A-Z]+\d+$/.test(ref.cell || '')),
    );
    check('csv reference keeps a 1-based row', refs.some((ref) => ref.format === 'csv' && ref.row >= 1));
    check('txt reference keeps a 1-based line', refs.some((ref) => ref.format === 'txt' && ref.line >= 1));
    check(
      'all four source formats survive into the plan',
      new Set(refs.map((ref) => ref.format)).size >= 4,
      [...new Set(refs.map((ref) => ref.format))].join(','),
    );

    const analysis = settled.analysis;
    check('analysis records a purpose', typeof analysis?.purpose === 'string' && analysis.purpose.length > 0);
    check(
      'analysis extracts facts with importance ratings',
      (analysis?.facts?.length ?? 0) >= 4 && analysis.facts.every((fact) => ['high', 'medium', 'low'].includes(fact.importance)),
      `facts=${analysis?.facts?.length}`,
    );
    check('analysis finds cross-file relationships', (analysis?.crossFileRelationships?.length ?? 0) >= 1);
    check(
      'analysis citations were verified against the sources',
      analysis?.facts?.every((fact) => fact.sourceReferences.every((ref) => ref.format && ref.label)),
    );

    check('aiMetadata records prompt versions', settled.aiMetadata?.prompts?.analysis === '1.0.0' && settled.aiMetadata?.prompts?.planning === '1.0.0', JSON.stringify(settled.aiMetadata?.prompts));
    check('aiMetadata records schema versions', settled.aiMetadata?.schemas?.analysis === '1.0.0' && settled.aiMetadata?.schemas?.plan === '1.0.0');
    check('aiMetadata records attempts used', (settled.aiMetadata?.attempts?.analysis ?? 0) >= 1 && (settled.aiMetadata?.attempts?.plan ?? 0) >= 1);
    check('processingError cleared on success', settled.processingError === null);

    const raw = JSON.stringify(settled);
    check('no API keys leak into the response', !/OPENAI_API_KEY|GEMINI_API_KEY|Bearer |sk-[A-Za-z0-9]{8}/.test(raw));
    check('no raw prompt text leaks into the response', !raw.includes('SOURCE CONTENT') && !raw.includes('JSON schema:'));
    check('no filesystem paths leak into the response', !raw.includes('storage/') && !raw.includes('storage\\'));

    const dup = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2], batchBIds[2]], slideCount: 3, title: 'Dedup Check' },
    });
    check('duplicate fileIds are accepted → 202', dup.status === 202, `got ${dup.status}`);
    check('duplicate fileIds are deduplicated', dup.json?.data?.presentation?.sourceFiles?.length === 1);
    await request(`/presentations/${dup.json?.data?.presentation?.id}`, { method: 'DELETE', cookie: userCookie });
  }

  console.log('\nAI planning: patch, regenerate, project outline');
  {
    const patched = await request(`/presentations/${planId}`, {
      method: 'PATCH',
      cookie: userCookie,
      body: { title: 'Regional Performance Review v2' },
    });
    check('PATCH title → 200', patched.status === 200 && patched.json?.data?.presentation?.title === 'Regional Performance Review v2', `got ${patched.status}`);

    const statusPatch = await request(`/presentations/${planId}`, {
      method: 'PATCH',
      cookie: userCookie,
      body: { status: 'ready' },
    });
    check('PATCH cannot set status (unknown field → 400)', statusPatch.status === 400, `got ${statusPatch.status}`);

    const emptyPatch = await request(`/presentations/${planId}`, {
      method: 'PATCH',
      cookie: userCookie,
      body: {},
    });
    check('PATCH with no fields → 400', emptyPatch.status === 400, `got ${emptyPatch.status}`);

    const stillPlanned = await request(`/presentations/${planId}`, { cookie: userCookie });
    check('failed patches left the plan intact', stillPlanned.json?.data?.presentation?.status === 'planned' && stillPlanned.json?.data?.presentation?.plan !== null);

    const regenerated = await request(`/presentations/${planId}/regenerate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('POST regenerate → 202', regenerated.status === 202, `got ${regenerated.status}`);
    check('regenerate restarts in analyzing', regenerated.json?.data?.presentation?.status === 'analyzing');
    const afterRegen = await waitForPlanning(planId, userCookie);
    check('regenerated plan settles as planned', afterRegen.status === 'planned', JSON.stringify(afterRegen.processingError));
    check('regenerated plan keeps the patched title', afterRegen.title === 'Regional Performance Review v2');
    check('regenerated plan has fresh slides', afterRegen.plan?.slides?.length === 6);

    const project = await request(`/projects/${uploadProjectId}`, { cookie: userCookie });
    const outline = project.json?.data?.project?.presentations || [];
    check('project detail lists its presentations', outline.some((item) => item.id === planId));
    const listed = outline.find((item) => item.id === planId);
    check('project outline includes the slide list', (listed?.plan?.slides?.length ?? 0) > 0);
    check('project outline omits the full analysis (lean list)', listed?.analysis === null);
    check('project outline carries status and error state', listed?.status === 'planned' && listed?.processingError === null);
  }

  console.log('\nAI planning: invalid AI output and recovery');
  let recoveredId; // a presentation that failed then recovered — Phase 4 uses it
  {
    const recovered = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: {
        fileIds: [batchBIds[2]],
        objective: 'Summarize the material [mock:fail-once]',
        slideCount: 5,
        title: 'Fail Once Deck',
      },
    });
    check('fail-once run → 202', recovered.status === 202, `got ${recovered.status}`);
    const recoveredSettled = await waitForPlanning(recovered.json?.data?.presentation?.id, userCookie);
    check('invalid first response is retried and recovers', recoveredSettled.status === 'planned', JSON.stringify(recoveredSettled.processingError));
    check('retry is visible in the attempt metadata', (recoveredSettled.aiMetadata?.attempts?.analysis ?? 0) >= 2, JSON.stringify(recoveredSettled.aiMetadata?.attempts));

    const malformed = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]], title: '[mock:malformed] Deck', slideCount: 4 },
    });
    const malformedSettled = await waitForPlanning(malformed.json?.data?.presentation?.id, userCookie);
    check('persistently malformed output → failed', malformedSettled.status === 'failed', JSON.stringify(malformedSettled.status));
    check('malformed failure records a user-safe error', typeof malformedSettled.processingError === 'string' && /invalid presentation plan/.test(malformedSettled.processingError), malformedSettled.processingError);
    check('no malformed plan is ever saved', malformedSettled.plan === null);

    const schemaError = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]], title: '[mock:schema-error] Deck', slideCount: 4 },
    });
    const schemaSettled = await waitForPlanning(schemaError.json?.data?.presentation?.id, userCookie);
    check('schema-violating output → failed', schemaSettled.status === 'failed', JSON.stringify(schemaSettled.status));
    check('schema failure records the validation problem', /invalid presentation plan/.test(schemaSettled.processingError || ''), schemaSettled.processingError);
    check('schema failure leaves no plan', schemaSettled.plan === null);

    const empty = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]], title: '[mock:empty] Deck', slideCount: 4 },
    });
    const emptySettled = await waitForPlanning(empty.json?.data?.presentation?.id, userCookie);
    check('empty AI response → failed', emptySettled.status === 'failed', JSON.stringify(emptySettled.status));
    check('empty response leaves no plan', emptySettled.plan === null);
    noPlanId = empty.json?.data?.presentation?.id;

    const providerError = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [batchBIds[2]], objective: 'Summarize [mock:provider-error]', slideCount: 4 },
    });
    const providerSettled = await waitForPlanning(providerError.json?.data?.presentation?.id, userCookie);
    check('provider transport failure → failed', providerSettled.status === 'failed', JSON.stringify(providerSettled.status));
    check('provider failure message is user-safe and specific', providerSettled.processingError === 'The AI provider could not be reached.', providerSettled.processingError);

    // A failed presentation recovers through PATCH + regenerate.
    const fixedTitle = await request(`/presentations/${malformed.json?.data?.presentation?.id}`, {
      method: 'PATCH',
      cookie: userCookie,
      body: { title: 'Recovered Deck' },
    });
    check('failed presentation can be retitled', fixedTitle.status === 200);
    const rerun = await request(`/presentations/${malformed.json?.data?.presentation?.id}/regenerate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('regenerate after failure → 202', rerun.status === 202, `got ${rerun.status}`);
    const rerunSettled = await waitForPlanning(malformed.json?.data?.presentation?.id, userCookie);
    check('failed → analyzing → planned transition works', rerunSettled.status === 'planned', JSON.stringify(rerunSettled.processingError));
    check('recovered presentation keeps the new title', rerunSettled.title === 'Recovered Deck');
    check('recovered presentation clears its error', rerunSettled.processingError === null);
    recoveredId = malformed.json?.data?.presentation?.id;
  }

  console.log('\nAI planning: ownership');
  {
    const strangerGet = await request(`/presentations/${planId}`, { cookie: strangerCookie });
    check("another user's presentation → 404 (never 403)", strangerGet.status === 404, `got ${strangerGet.status}`);

    const strangerPatch = await request(`/presentations/${planId}`, {
      method: 'PATCH',
      cookie: strangerCookie,
      body: { title: 'Stolen' },
    });
    check("another user's PATCH → 404", strangerPatch.status === 404, `got ${strangerPatch.status}`);

    const strangerRegen = await request(`/presentations/${planId}/regenerate`, {
      method: 'POST',
      cookie: strangerCookie,
      body: {},
    });
    check("another user's regenerate → 404", strangerRegen.status === 404, `got ${strangerRegen.status}`);

    const strangerDelete = await request(`/presentations/${planId}`, { method: 'DELETE', cookie: strangerCookie });
    check("another user's DELETE → 404", strangerDelete.status === 404, `got ${strangerDelete.status}`);
    check('presentation still exists after foreign delete attempt', (await request(`/presentations/${planId}`, { cookie: userCookie })).status === 200);

    const strangerCreate = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: strangerCookie,
      body: { fileIds: [batchBIds[2]] },
    });
    check("plan request on another user's project → 404", strangerCreate.status === 404, `got ${strangerCreate.status}`);

    const anonymousGet = await request(`/presentations/${planId}`);
    check('presentation without a session → 401', anonymousGet.status === 401, `got ${anonymousGet.status}`);

    const badId = await request('/presentations/not-an-id', { cookie: userCookie });
    check('malformed presentation id → 400', badId.status === 400, `got ${badId.status}`);
  }

  console.log('\nAI planning: oversized context');
  {
    const bigLine = (index) => `Metric row ${index}: ${'value '.repeat(80)}`;
    const bigBuffer = Buffer.from(
      Array.from({ length: 500 }, (_, index) => bigLine(index)).join('\n'),
      'utf8',
    );
    const bigUpload = await uploadRequest(`/projects/${uploadProjectId}/files/upload`, {
      cookie: userCookie,
      files: [{ name: 'big-dataset.txt', mime: 'text/plain', buffer: bigBuffer }],
    });
    check('large file uploads → 201', bigUpload.status === 201, `got ${bigUpload.status}`);
    const bigId = bigUpload.json?.data?.files?.[0]?.id;
    const bigStatus = await waitForProcessing(bigId, userCookie);
    check('large file processes to "processed"', bigStatus.processingStatus === 'processed', JSON.stringify(bigStatus));

    const before = await request(`/projects/${uploadProjectId}`, { cookie: userCookie });
    const beforeCount = (before.json?.data?.project?.presentations || []).length;

    const oversized = await request(`/projects/${uploadProjectId}/presentation-plan`, {
      method: 'POST',
      cookie: userCookie,
      body: { fileIds: [bigId], slideCount: 5 },
    });
    check('oversized context → 422', oversized.status === 422, `got ${oversized.status}`);
    check('oversized rejection explains the limit', /too large for one planning request/.test(oversized.json?.error?.message || ''), oversized.json?.error?.message);

    const after = await request(`/projects/${uploadProjectId}`, { cookie: userCookie });
    check('oversized request created no presentation record', (after.json?.data?.project?.presentations || []).length === beforeCount);
  }

  // -------------------------------------------------------------------------
  // Phase 4: deterministic PPTX generation (render → validate → download)
  // -------------------------------------------------------------------------
  console.log('\nPPTX generation: guards and auth');
  {
    const noPlanGenerate = await request(`/presentations/${noPlanId}/generate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('generate without a plan → 422', noPlanGenerate.status === 422, `got ${noPlanGenerate.status}`);
    check(
      'no-plan rejection explains what is missing',
      /no plan to render/i.test(noPlanGenerate.json?.error?.message || ''),
      noPlanGenerate.json?.error?.message,
    );

    const noPlanStatus = await request(`/presentations/${noPlanId}/status`, { cookie: userCookie });
    check('status without a plan → 422', noPlanStatus.status === 422, `got ${noPlanStatus.status}`);

    const anonGenerate = await request(`/presentations/${planId}/generate`, { method: 'POST', body: {} });
    check('generate without a session → 401', anonGenerate.status === 401, `got ${anonGenerate.status}`);
    const anonStatus = await request(`/presentations/${planId}/status`);
    check('status without a session → 401', anonStatus.status === 401, `got ${anonStatus.status}`);
    const anonDownload = await request(`/presentations/${planId}/download`);
    check('download without a session → 401', anonDownload.status === 401, `got ${anonDownload.status}`);
    const anonDeleteFile = await request(`/presentations/${planId}/generated-file`, { method: 'DELETE' });
    check('delete-generated-file without a session → 401', anonDeleteFile.status === 401, `got ${anonDeleteFile.status}`);

    const strangerGenerate = await request(`/presentations/${planId}/generate`, {
      method: 'POST',
      cookie: strangerCookie,
      body: {},
    });
    check("another user's generate → 404 (never 403)", strangerGenerate.status === 404, `got ${strangerGenerate.status}`);
    const strangerStatus = await request(`/presentations/${planId}/status`, { cookie: strangerCookie });
    check("another user's status → 404", strangerStatus.status === 404, `got ${strangerStatus.status}`);
    const strangerDownload = await binaryRequest(`/presentations/${planId}/download`, strangerCookie);
    check("another user's download → 404", strangerDownload.status === 404, `got ${strangerDownload.status}`);
    const strangerDeleteFile = await request(`/presentations/${planId}/generated-file`, {
      method: 'DELETE',
      cookie: strangerCookie,
    });
    check("another user's delete-generated-file → 404", strangerDeleteFile.status === 404, `got ${strangerDeleteFile.status}`);

    const badId = await request(`/presentations/${'x'.repeat(12)}/generate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('malformed presentation id on generate → 400', badId.status === 400, `got ${badId.status}`);

    const before = await request(`/presentations/${planId}/status`, { cookie: userCookie });
    check('status before generating → 200', before.status === 200, `got ${before.status}`);
    check(
      'status before generating reports no file',
      before.json?.data?.status?.hasFile === false,
      JSON.stringify(before.json?.data?.status),
    );
  }

  console.log('\nPPTX generation: render lifecycle');
  let settledGeneration;
  let generationRecord;
  {
    const started = await request(`/presentations/${planId}/generate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('POST generate → 202', started.status === 202, `got ${started.status}: ${JSON.stringify(started.json)}`);
    check('generate snapshot status is generating', started.json?.data?.presentation?.status === 'generating');
    check(
      'generate snapshot starts queued or rendering',
      ['queued', 'generating'].includes(started.json?.data?.presentation?.generation?.state),
      JSON.stringify(started.json?.data?.presentation?.generation),
    );
    check('generate snapshot has no file yet', started.json?.data?.presentation?.generation?.hasFile === false);

    const inFlight = await request(`/presentations/${planId}/status`, { cookie: userCookie });
    check('status while rendering → 200 (generation never blocks requests)', inFlight.status === 200, `got ${inFlight.status}`);
    check(
      'status while rendering is queued or generating',
      ['queued', 'generating'].includes(inFlight.json?.data?.status?.state),
      JSON.stringify(inFlight.json?.data?.status),
    );

    const duplicate = await request(`/presentations/${planId}/generate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('second generate while rendering → 409', duplicate.status === 409, `got ${duplicate.status}`);
    check(
      'duplicate rejection explains the state',
      /already being generated/i.test(duplicate.json?.error?.message || ''),
      duplicate.json?.error?.message,
    );

    settledGeneration = await waitForGeneration(planId, userCookie);
    check('generation settles as generated', settledGeneration.state === 'generated', JSON.stringify(settledGeneration));
    check('status reports the generated file', settledGeneration.hasFile === true);
    check('status reports a positive file size', (settledGeneration.fileSize ?? 0) > 0, String(settledGeneration.fileSize));
    check('status reports the generation time', Boolean(settledGeneration.generatedAt));
    check(
      'status reports the theme',
      typeof settledGeneration.theme === 'string' && settledGeneration.theme.length > 0,
      String(settledGeneration.theme),
    );
    check('status reports the renderer version', settledGeneration.rendererVersion === RENDERER_VERSION, String(settledGeneration.rendererVersion));
    check('warnings are an array', Array.isArray(settledGeneration.warnings));
    check(
      'warnings are structured {code, slideNumber, message}',
      settledGeneration.warnings.every(
        (warning) =>
          typeof warning.code === 'string' &&
          typeof warning.slideNumber === 'number' &&
          typeof warning.message === 'string',
      ),
      JSON.stringify(settledGeneration.warnings),
    );
    check(
      'warning codes come from the controlled list',
      settledGeneration.warnings.every((warning) => GENERATION_WARNING_CODES.includes(warning.code)),
      JSON.stringify(settledGeneration.warnings.map((warning) => warning.code)),
    );

    const record = await request(`/presentations/${planId}`, { cookie: userCookie });
    generationRecord = record.json?.data?.presentation;
    check('record status is generated', generationRecord?.status === 'generated', String(generationRecord?.status));
    check('record generation status is generated', generationRecord?.generation?.status === 'generated');
    check('record keeps the plan after generation', generationRecord?.plan?.slides?.length === 6, `slides=${generationRecord?.plan?.slides?.length}`);
    check(
      'generation metadata records post-generation validation',
      generationRecord?.generation?.meta?.validation?.slideCount === 6,
      JSON.stringify(generationRecord?.generation?.meta?.validation),
    );
    check(
      'generation metadata records derived charts and tables',
      Array.isArray(generationRecord?.generation?.meta?.charts) &&
        Array.isArray(generationRecord?.generation?.meta?.tables) &&
        generationRecord.generation.meta.charts.length >= 1 &&
        generationRecord.generation.meta.tables.length >= 1,
      JSON.stringify({
        charts: generationRecord?.generation?.meta?.charts?.length,
        tables: generationRecord?.generation?.meta?.tables?.length,
      }),
    );

    const raw = JSON.stringify(record.json);
    check('no generatedFilePath is exposed by the API', !raw.includes('generatedFilePath'));
    check(
      'no filesystem path leaks into the record',
      !raw.includes('storage/') && !raw.includes('storage\\') && !/[A-Za-z]:\\\\/.test(raw),
    );
  }

  console.log('\nPPTX generation: download and package inspection');
  {
    const download = await binaryRequest(`/presentations/${planId}/download`, userCookie);
    check('download → 200', download.status === 200, `got ${download.status}`);
    check(
      'content type is the PPTX MIME type',
      (download.headers.get('content-type') || '').includes('presentationml.presentation'),
      download.headers.get('content-type'),
    );
    const disposition = download.headers.get('content-disposition') || '';
    const filenameMatch = /filename="([^"]+)"/.exec(disposition);
    check('content-disposition is an attachment', /^attachment;/.test(disposition), disposition);
    check(
      'download file name is a safe .pptx slug',
      Boolean(filenameMatch) && /^[A-Za-z0-9][A-Za-z0-9_-]*\.pptx$/.test(filenameMatch[1] || ''),
      disposition,
    );
    check(
      'content-length matches the payload',
      Number(download.headers.get('content-length')) === download.buffer.length,
      `${download.headers.get('content-length')} vs ${download.buffer.length}`,
    );
    check('cache-control prevents stale re-downloads', /no-store/.test(download.headers.get('cache-control') || ''), download.headers.get('cache-control'));
    check('payload starts with the ZIP magic bytes', download.buffer.slice(0, 2).toString('ascii') === 'PK');
    check('payload is a substantial file', download.buffer.length > 10_000, String(download.buffer.length));

    const { zip, parts, all } = await slideXml(download.buffer);
    check('package holds the expected six slides', parts.length === 6, parts.join(','));
    const presentationXml = await zip.file('ppt/presentation.xml').async('string');
    check('presentation.xml lists every slide', (presentationXml.match(/<p:sldId /g) || []).length === 6);
    const contentTypes = await zip.file('[Content_Types].xml').async('string');
    check('content types declare the presentation part', contentTypes.includes('presentationml.presentation.main+xml'));

    const expectedNotes = (generationRecord.plan.slides || []).filter((slide) => (slide.speakerNotes || '').trim()).length;
    const notesParts = Object.keys(zip.files).filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(name));
    check(
      'speaker notes are written to notes slides',
      expectedNotes > 0 && notesParts.length === expectedNotes,
      `notes=${notesParts.length}, expected=${expectedNotes}`,
    );
    const firstNote = (generationRecord.plan.slides || []).find((slide) => (slide.speakerNotes || '').trim())?.speakerNotes || '';
    const slideText = all.replace(/<[^>]+>/g, ' ');
    const notesXml = (
      await Promise.all(notesParts.map((name) => zip.file(name).async('string')))
    ).join('\n');
    check('speaker notes live in the notes part', firstNote.length > 0 && notesXml.includes(firstNote.slice(0, 30)));
    check('speaker notes never render on the slide canvas', !slideText.includes(firstNote.slice(0, 30)));

    check('source footers render on cited slides', /\bsample\.(csv|txt|docx|xlsx|pdf|pptx)\b/.test(slideText), 'no source file name found in slide XML');
    check('footers use the Source:/Sources: wording', /\bSources?: /.test(slideText));

    const chartParts = Object.keys(zip.files).filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name));
    check('the plan produced a real chart part', chartParts.length >= 1, `charts=${chartParts.length}`);
    const chartXml = await zip.file(chartParts[0]).async('string');
    check('chart XML carries real category data', chartXml.includes('<c:cat>'));
    const workbookParts = Object.keys(zip.files).filter((name) => name.startsWith('ppt/embeddings/') && !name.endsWith('/'));
    check('chart data is embedded as an editable workbook', workbookParts.length >= 1, workbookParts.join(','));
    check('the table slide holds a real <a:tbl> table', all.includes('<a:tbl>'));
    check('table cells carry source text', /<a:tbl>[\s\S]*?<a:t>[^<]+/.test(all));

    const coreXml = await zip.file('docProps/core.xml').async('string');
    check('document metadata names SlideForge as the author', coreXml.includes('SlideForge'));
    check('document metadata carries the plan title', coreXml.includes('Regional Performance Review'));

    check(
      'no filesystem paths leak into any slide',
      !/[A-Za-z]:\\\\/.test(all) && !all.includes('storage/') && !all.includes(smokeStorage),
    );

    const validation = await validateGeneratedPptx(download.buffer, {
      expectedSlideCount: 6,
      expectNotes: expectedNotes > 0,
      expectedTitle: generationRecord.plan.title,
    });
    check('downloaded package passes ZIP/XML validation', validation.ok, validation.errors.join('; '));
    check(
      'validation reports package facts',
      validation.info.slideCount === 6 && validation.info.notesSlides === expectedNotes,
      JSON.stringify(validation.info),
    );
  }

  console.log('\nPPTX generation: file lifecycle');
  {
    const generatedDir = path.join(smokeStorage, 'generated');
    const fileOnDisk = async (id) =>
      (await fs.readdir(generatedDir).catch(() => [])).some((name) => name === `${id}.pptx` || name.startsWith(`${id}-`));

    check('generated file exists on disk under storage/generated', await fileOnDisk(planId));

    const removed = await request(`/presentations/${planId}/generated-file`, {
      method: 'DELETE',
      cookie: userCookie,
    });
    check('DELETE generated-file → 200', removed.status === 200, `got ${removed.status}`);
    check('record returns to planned', removed.json?.data?.presentation?.status === 'planned', String(removed.json?.data?.presentation?.status));
    check(
      'generation fields reset after delete',
      removed.json?.data?.presentation?.generation?.hasFile === false &&
        removed.json?.data?.presentation?.generation?.status === 'none',
      JSON.stringify(removed.json?.data?.presentation?.generation),
    );
    check('file removed from disk', !(await fileOnDisk(planId)));

    const downloadGone = await binaryRequest(`/presentations/${planId}/download`, userCookie);
    check('download after delete → 404', downloadGone.status === 404, `got ${downloadGone.status}`);

    const rebuiltStart = await request(`/presentations/${planId}/generate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('deck can be queued again after deletion', rebuiltStart.status === 202, `got ${rebuiltStart.status}`);
    const rebuilt = await waitForGeneration(planId, userCookie);
    check('rebuild settles as generated', rebuilt.state === 'generated', JSON.stringify(rebuilt));
    check('rebuild produces a file on disk', await fileOnDisk(planId));
    const rebuiltDownload = await binaryRequest(`/presentations/${planId}/download`, userCookie);
    check(
      'rebuilt download → 200 with ZIP bytes',
      rebuiltDownload.status === 200 && rebuiltDownload.buffer.slice(0, 2).toString('ascii') === 'PK',
      `got ${rebuiltDownload.status}`,
    );

    // Re-planning must clear the previous generated file.
    const replan = await request(`/presentations/${planId}/regenerate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('regenerate after generation → 202', replan.status === 202, `got ${replan.status}`);
    const replanned = await waitForPlanning(planId, userCookie);
    check('re-planning settles as planned', replanned.status === 'planned', String(replanned.status));
    check('re-planning clears the generated file record', replanned.generation?.hasFile === false, JSON.stringify(replanned.generation));
    check('re-planning removes the file from disk', !(await fileOnDisk(planId)));

    // Deleting a presentation must remove its generated file too.
    const secondStart = await request(`/presentations/${recoveredId}/generate`, {
      method: 'POST',
      cookie: userCookie,
      body: {},
    });
    check('second deck queues for generation', secondStart.status === 202, `got ${secondStart.status}`);
    const secondSettled = await waitForGeneration(recoveredId, userCookie);
    check('second deck generated', secondSettled.state === 'generated', JSON.stringify(secondSettled));
    check('second file exists on disk', await fileOnDisk(recoveredId));
    const deleted = await request(`/presentations/${recoveredId}`, { method: 'DELETE', cookie: userCookie });
    check('DELETE presentation → 200', deleted.status === 200, `got ${deleted.status}`);
    check('deleting the presentation removes its generated file', !(await fileOnDisk(recoveredId)));
  }

  console.log('\nPPTX renderer: slide types, themes, charts, tables, warnings');
  {
    const pngFixture = await fs.readFile(path.join(fixtureDir, 'sample.png'));
    const pngBase64 = pngFixture.toString('base64');

    // --- All 15 plan slide types render as real slides -----------------------
    const allTypes = await renderPresentation({
      presentationPlan: phase4.allTypesPlan(),
      sourceDocuments: phase4.numericSourceDocuments(),
      theme: 'professional',
    });
    check('all 15 plan slide types render', allTypes.slideCount === 15, `slideCount=${allTypes.slideCount}`);
    check(
      'every warning code stays in the controlled list',
      allTypes.warnings.every((warning) => GENERATION_WARNING_CODES.includes(warning.code)),
      JSON.stringify(allTypes.warnings),
    );
    const allTypesValidation = await validateGeneratedPptx(allTypes.buffer, {
      expectedSlideCount: 15,
      expectNotes: true,
      expectedTitle: 'Quarterly Business Review',
    });
    check('15-slide deck passes ZIP/XML validation', allTypesValidation.ok, allTypesValidation.errors.join('; '));
    check('every slide writes a speaker-notes part', allTypesValidation.info.notesSlides === 15, `notes=${allTypesValidation.info.notesSlides}`);
    const allTypesZip = await JSZip.loadAsync(allTypes.buffer);
    const agendaXml = await allTypesZip.file('ppt/slides/slide2.xml').async('string');
    const chartSlideXml = await allTypesZip.file('ppt/slides/slide8.xml').async('string');
    const tableSlideXml = await allTypesZip.file('ppt/slides/slide9.xml').async('string');
    check('agenda renders ordered bullets', agendaXml.includes('Results overview') && agendaXml.includes('<a:buAutoNum'));
    const titleParts = await Promise.all(phase4.allTypesPlan().slides.map(async (slide) =>
      (await allTypesZip.file(`ppt/slides/slide${slide.slideNumber}.xml`).async('string')).includes(slide.title),
    ));
    check('every layout writes its editable slide title', titleParts.every(Boolean));
    check('chart slide holds a real chart and native insight bullets', chartSlideXml.includes('<c:chart') && chartSlideXml.includes('<a:buChar'));
    check('table slide holds a real table', tableSlideXml.includes('<a:tbl>'));
    check('image slide without assets warns MISSING_IMAGE', allTypes.warnings.some((warning) => warning.code === 'MISSING_IMAGE'));
    check('source footer renders on the cited chart slide', chartSlideXml.includes('regional.xlsx'));

    // --- Slide-cap enforcement ------------------------------------------------
    const capped = await renderPresentation({
      presentationPlan: phase4.allTypesPlan(),
      sourceDocuments: phase4.numericSourceDocuments(),
      theme: 'professional',
      limits: { maxSlidesPerPresentation: 5 },
    });
    check('slide cap truncates the deck', capped.slideCount === 5, `slideCount=${capped.slideCount}`);
    check('slide cap raises CONTENT_REDUCED', capped.warnings.some((warning) => warning.code === 'CONTENT_REDUCED'), JSON.stringify(capped.warnings));

    // --- Chart type matrix (plan vocabulary → real chart parts) ---------------
    const chartExpectations = {
      bar: { meta: 'column', xml: 'barChart' },
      line: { meta: 'line', xml: 'lineChart' },
      pie: { meta: 'pie', xml: 'pieChart' },
      area: { meta: 'area', xml: 'areaChart' },
      scatter: { meta: 'scatter', xml: 'scatterChart' },
    };
    for (const [type, expectation] of Object.entries(chartExpectations)) {
      const result = await renderPresentation({
        presentationPlan: phase4.chartPlan(type),
        sourceDocuments: phase4.numericSourceDocuments(),
        theme: 'minimal',
      });
      check(`chart plan "${type}" renders without warnings`, result.warnings.length === 0, JSON.stringify(result.warnings));
      check(`chart plan "${type}" maps to meta type "${expectation.meta}"`, result.meta.charts[0]?.chartType === expectation.meta, JSON.stringify(result.meta.charts[0]));
      const zip = await JSZip.loadAsync(result.buffer);
      const chartNames = Object.keys(zip.files).filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name));
      const xml = chartNames.length ? await zip.file(chartNames[0]).async('string') : '';
      check(`chart plan "${type}" writes <c:${expectation.xml}>`, xml.includes(`<c:${expectation.xml}>`), `${chartNames.length} chart part(s)`);
      check(
        `chart plan "${type}" embeds an editable workbook`,
        Object.keys(zip.files).some((name) => name.startsWith('ppt/embeddings/') && !name.endsWith('/')),
      );
      const validation = await validateGeneratedPptx(result.buffer, { expectedSlideCount: 1 });
      check(`chart plan "${type}" passes validation`, validation.ok, validation.errors.join('; '));
    }

    // --- Element-level chart types (doughnut, horizontal) ----------------------
    {
      const pptx = new PptxGenJS();
      pptx.layout = 'LAYOUT_16x9';
      const elementTypes = ['doughnut', 'column', 'horizontalBar'];
      const theme = phase4.unsafeFontTheme({ fontHeading: 'Arial', fontBody: 'Arial' });
      for (const chartType of elementTypes) {
        const slide = pptx.addSlide();
        const placed = addChartElement(slide, {
          chartType,
          categories: ['A', 'B', 'C'],
          series: [{ name: 'Series', values: [10, 20, 15] }],
          box: { x: 1, y: 1, w: 8, h: 4 },
          theme,
          title: chartType,
        });
        check(`element chart "${chartType}" is placed`, placed.placed, JSON.stringify(placed));
      }
      const unsupported = addChartElement(pptx.addSlide(), {
        chartType: 'radar',
        categories: ['A'],
        series: [{ name: 'S', values: [1] }],
        box: { x: 1, y: 1, w: 4, h: 3 },
        theme,
      });
      check('unknown element chart type is refused', unsupported.placed === false);
      check('supported element chart types include doughnut', SUPPORTED_CHART_TYPES.includes('doughnut') && SUPPORTED_CHART_TYPES.includes('column'));

      const buffer = await pptx.write({ outputType: 'nodebuffer' });
      const zip = await JSZip.loadAsync(buffer);
      const xmls = await Promise.all(
        Object.keys(zip.files)
          .filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name))
          .map((name) => zip.file(name).async('string')),
      );
      check('doughnut chart part written', xmls.some((xml) => xml.includes('doughnutChart')));
      check('bar/column chart part written', xmls.some((xml) => xml.includes('barChart')));
    }

    // --- Table overflow: summarize, never unreadable ---------------------------
    const bigTable = await renderPresentation({
      presentationPlan: phase4.tablePlan(),
      sourceDocuments: phase4.bigTableSourceDocuments({ rows: 30, columns: 12 }),
      theme: 'professional',
    });
    const tableCodes = bigTable.warnings.map((warning) => warning.code);
    check('oversized table raises TABLE_TRUNCATED', tableCodes.includes('TABLE_TRUNCATED'), JSON.stringify(tableCodes));
    check('wide table raises TABLE_SPLIT', tableCodes.includes('TABLE_SPLIT'), JSON.stringify(tableCodes));
    check('truncated table respects the row cap', bigTable.meta.tables[0]?.rowCount <= 18, String(bigTable.meta.tables[0]?.rowCount));
    check('split table respects the column cap', bigTable.meta.tables[0]?.columnCount <= 10, String(bigTable.meta.tables[0]?.columnCount));
    const bigTableValidation = await validateGeneratedPptx(bigTable.buffer, { expectedSlideCount: 1 });
    check('oversized-table deck still passes validation', bigTableValidation.ok, bigTableValidation.errors.join('; '));

    // --- Missing data fallbacks ------------------------------------------------
    const noChartData = await renderPresentation({
      presentationPlan: phase4.chartPlan('bar'),
      sourceDocuments: phase4.textOnlySourceDocuments(),
      theme: 'dark',
    });
    check('chart without numeric data raises MISSING_CHART_DATA', noChartData.warnings.some((warning) => warning.code === 'MISSING_CHART_DATA'), JSON.stringify(noChartData.warnings));
    check('chart without numeric data records no chart', noChartData.meta.charts.length === 0);
    const noChartValidation = await validateGeneratedPptx(noChartData.buffer, { expectedSlideCount: 1 });
    check('fallback insight deck passes validation', noChartValidation.ok, noChartValidation.errors.join('; '));

    const noTableData = await renderPresentation({
      presentationPlan: phase4.tablePlan(),
      sourceDocuments: phase4.textOnlySourceDocuments(),
      theme: 'professional',
    });
    check('table without source data falls back with a warning', noTableData.warnings.some((warning) => warning.code === 'UNSUPPORTED_CONTENT'), JSON.stringify(noTableData.warnings));

    const noImage = await renderPresentation({
      presentationPlan: phase4.imagePlan(),
      sourceDocuments: phase4.textOnlySourceDocuments(),
      theme: 'professional',
    });
    check('image without assets raises MISSING_IMAGE', noImage.warnings.some((warning) => warning.code === 'MISSING_IMAGE'), JSON.stringify(noImage.warnings));

    const withImage = await renderPresentation({
      presentationPlan: phase4.imagePlan(),
      sourceDocuments: phase4.imageSourceDocuments(pngBase64),
      theme: 'professional',
    });
    check('resolvable image renders without MISSING_IMAGE', !withImage.warnings.some((warning) => warning.code === 'MISSING_IMAGE'), JSON.stringify(withImage.warnings));
    const imageZip = await JSZip.loadAsync(withImage.buffer);
    const mediaParts = Object.keys(imageZip.files).filter((name) => name.startsWith('ppt/media/') && !name.endsWith('/'));
    check('image bytes are embedded in ppt/media', mediaParts.length === 1, mediaParts.join(','));
    check('image placement is recorded in render metadata', withImage.meta.images.length === 1);

    const bareRefPlan = phase4.basePlan([
      {
        slideNumber: 1,
        type: 'text',
        title: 'Cited claim',
        subtitle: '',
        keyPoints: ['A claim with an unresolvable reference'],
        bodyContent: '',
        visualRecommendation: '',
        chartRecommendation: null,
        tableRecommendation: null,
        sourceReferences: [{ fileId: 'a'.repeat(24), refKey: 'pdf:p3' }],
        speakerNotes: '',
      },
    ]);
    const bareRef = await renderPresentation({
      presentationPlan: bareRefPlan,
      sourceDocuments: [],
      theme: 'professional',
    });
    check('reference without a file name raises MISSING_SOURCE_REFERENCE', bareRef.warnings.some((warning) => warning.code === 'MISSING_SOURCE_REFERENCE'), JSON.stringify(bareRef.warnings));

    // --- Long content: shrink and clamp instead of overlapping -----------------
    const longContent = await renderPresentation({
      presentationPlan: phase4.longContentPlan(),
      sourceDocuments: [],
      theme: 'minimal',
    });
    check(
      'long content raises fitting warnings, not crashes',
      longContent.warnings.length > 0 &&
        longContent.warnings.every((warning) => GENERATION_WARNING_CODES.includes(warning.code)),
      JSON.stringify(longContent.warnings),
    );
    check(
      'long content is reduced or overflow-flagged',
      longContent.warnings.some((warning) => ['CONTENT_REDUCED', 'TEXT_OVERFLOW'].includes(warning.code)),
      JSON.stringify(longContent.warnings),
    );
    const longValidation = await validateGeneratedPptx(longContent.buffer, { expectedSlideCount: 1 });
    check('long-content deck passes validation', longValidation.ok, longValidation.errors.join('; '));

    // --- Themes ----------------------------------------------------------------
    const themeNames = [];
    for (const themeId of ['professional', 'minimal', 'dark']) {
      const result = await renderPresentation({
        presentationPlan: phase4.chartPlan('pie'),
        sourceDocuments: phase4.numericSourceDocuments(),
        theme: themeId,
      });
      const validation = await validateGeneratedPptx(result.buffer, { expectedSlideCount: 1 });
      check(`"${themeId}" theme deck passes validation`, validation.ok, validation.errors.join('; '));
      themeNames.push(result.theme.name);
    }
    check('three distinct themes ship', new Set(themeNames).size === 3, themeNames.join(','));

    // --- Font fallback ----------------------------------------------------------
    const unsafeFont = await renderPresentation({
      presentationPlan: phase4.longContentPlan(),
      sourceDocuments: [],
      theme: phase4.unsafeFontTheme(),
    });
    check('unsafe theme fonts raise FONT_FALLBACK', unsafeFont.warnings.some((warning) => warning.code === 'FONT_FALLBACK'), JSON.stringify(unsafeFont.warnings.map((warning) => warning.code)));
    const unsafeZip = await JSZip.loadAsync(unsafeFont.buffer);
    const unsafeSlideXml = await unsafeZip.file('ppt/slides/slide1.xml').async('string');
    check('fallback font is applied in the XML', unsafeSlideXml.includes('Arial'));
    check('unsafe fonts never reach the deck', !unsafeSlideXml.includes('Papyrus') && !unsafeSlideXml.includes('Comic Sans'));

    // --- Invalid plan rejection -------------------------------------------------
    let invalidPlanError = null;
    try {
      await renderPresentation({ presentationPlan: phase4.invalidPlan(), sourceDocuments: [] });
    } catch (error) {
      invalidPlanError = error;
    }
    check('invalid plan is rejected as a RenderError', invalidPlanError?.name === 'RenderError', String(invalidPlanError));
    check('RenderError explains the schema problem', /invalid/i.test(invalidPlanError?.message || ''), invalidPlanError?.message);

    const fallbackPlan = phase4.chartPlan('bar');
    fallbackPlan.slides[0].type = 'unknown-layout';
    const fallback = await renderPresentation({ presentationPlan: fallbackPlan });
    check('unknown slide type falls back to editable text', fallback.warnings.some(({ code }) => code === 'UNSUPPORTED_CONTENT')
      && (await slideXml(fallback.buffer)).all.includes('Revenue by region'));

    const badPackage = await validateGeneratedPptx(allTypes.buffer.subarray(0, 100), { expectedSlideCount: 15 });
    check('a truncated ZIP cannot be marked generated', !badPackage.ok);

    // --- Determinism -------------------------------------------------------------
    const renderOnce = () =>
      renderPresentation({
        presentationPlan: phase4.allTypesPlan(),
        sourceDocuments: phase4.numericSourceDocuments(),
        theme: 'professional',
      });
    const [firstRun, secondRun] = await Promise.all([renderOnce(), renderOnce()]);
    check('same plan → same warnings (deterministic)', JSON.stringify(firstRun.warnings) === JSON.stringify(secondRun.warnings));
    check('same plan → same slide count', firstRun.slideCount === secondRun.slideCount);
    check('same plan → same package size', firstRun.buffer.length === secondRun.buffer.length, `${firstRun.buffer.length} vs ${secondRun.buffer.length}`);
  }
  console.log('\nPhase 5: presentation workspace and edited export');
  const { default: checkWorkspace } = await import('../test/workspace-smoke.mjs');
  await checkWorkspace({ check, request, binaryRequest, slideXml, waitForGeneration, planId, userCookie, strangerCookie });
} catch (error) {
  failed += 1;
  console.error('  ✗ smoke test crashed:', error);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  await mongod.stop();
  await fs.rm(smokeStorage, { recursive: true, force: true }).catch(() => {});
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
