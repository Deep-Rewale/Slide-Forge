import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import JSZip from '../../server/node_modules/jszip/lib/index.js';
import { makeStageCPlan } from '../../server/test/stage-c-fixture.mjs';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';
import { buildCheckpoint } from '../../server/src/services/presentation/presentationSnapshots.js';
import { renderPlanSchema } from '../../server/src/services/presentation/pptx/pptxRenderer.js';
import { repairPackageObjectIds } from '../../server/src/services/presentation/pptx/pptxObjectIds.js';

const profiles = {
  small: (slides) => slides,
  'data-heavy': (slides) => Array.from({ length: 24 }, (_, i) => slides[i % 2 === 0 ? 1 : 3]),
  'image-heavy': (slides) => Array.from({ length: 24 }, () => slides[0]),
  'mixed-60': (slides) => Array.from({ length: 60 }, (_, i) => slides[i % slides.length]),
};
const mib = 1024 * 1024;
const file = new URL('demos-metrics.json', import.meta.url);

async function benchmark(name) {
  const raw = makeStageCPlan();
  const inputs = profiles[name](raw.slides).map((source, index) => {
    const slide = structuredClone(source);
    slide.slideNumber = index + 1;
    if (slide.design) slide.design.slideId = randomUUID();
    return slide;
  });
  const plan = renderPlanSchema.parse({ ...raw, slides: inputs, estimatedSlideCount: inputs.length });
  const durations = [];
  for (let iteration = 0; iteration < 12; iteration += 1) {
    const start = performance.now();
    plan.slides.forEach((slide) => resolveDesignSlide(slide, plan));
    durations.push(performance.now() - start);
  }
  const fileId = raw.slides[1].sourceReferences[0].fileId;
  const checkpoint = buildCheckpoint({ plan, sourceFiles: [fileId] }, [
    { fileId, documentId: '710000000000000000000001', processingRevision: 1, updatedAt: null },
  ], { reason: 'named', name: 'Resource probe', required: true });
  const elapsed = performance.now();
  const result = await new Promise((done, fail) => {
    const worker = new Worker(new URL('../../server/src/services/presentation/pptx/pptxWorker.js', import.meta.url), {
      workerData: { input: { presentationPlan: plan }, maxFileSizeBytes: 40 * mib },
    });
    worker.once('message', done);
    worker.once('error', fail);
    worker.once('exit', (code) => { if (code !== 0) fail(new Error(`Worker exit ${code}`)); });
  });
  const renderMs = performance.now() - elapsed;
  assert.ok(result.validation.ok, result.validation.errors.join('\n'));
  const requestBytes = Buffer.byteLength(JSON.stringify({ presentationPlan: plan, planVersion: 0 }));
  const checkpointBytes = Buffer.byteLength(JSON.stringify(checkpoint));
  const pptxBytes = result.result.buffer.byteLength;
  assert.ok(requestBytes <= mib && checkpointBytes <= 512 * 1024 && pptxBytes <= 40 * mib);
  const timings = durations.slice(2).sort((a, b) => a - b);
  return {
    name, slides: inputs.length, medianResolveMs: Number(timings[5].toFixed(1)),
    maxWarmResolveMs: Number(timings.at(-1).toFixed(1)), renderAndValidateMs: Math.round(renderMs),
    requestBytes, checkpointBytes, pptxBytes, peakProcessWithWorkerMiB: Number((process.resourceUsage().maxRSS / 1024).toFixed(1)),
  };
}

if (process.argv[2]) {
  process.stdout.write(JSON.stringify(await benchmark(process.argv[2])));
} else {
  const results = Object.keys(profiles).map((name) => {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), name], { encoding: 'utf8', timeout: 120000 });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  });
  await writeFile(file, JSON.stringify({ node: process.version, platform: process.platform, results }, null, 2));
  const before = await readFile(new URL('../phase-8-stage-a/decks/01-corporate.pptx', import.meta.url));
  const fixed = await repairPackageObjectIds(before);
  assert.notDeepEqual(fixed, before);
  const part = 'ppt/slides/slide5.xml';
  const xml = async (bytes) => (await JSZip.loadAsync(bytes)).file(part).async('string');
  const [oldXml, newXml] = await Promise.all([xml(before), xml(fixed)]);
  const names = (text) => [...text.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*)"/g)].map(([, id, name]) => ({ id: Number(id), name }));
  await mkdir(new URL('decks/', import.meta.url), { recursive: true });
  await writeFile(new URL('decks/corporate-ids-corrected.pptx', import.meta.url), fixed);
  await writeFile(new URL('legacy-object-ids.json', import.meta.url), JSON.stringify({ part, before: names(oldXml), after: names(newXml) }, null, 2));
  console.table(results);
}
