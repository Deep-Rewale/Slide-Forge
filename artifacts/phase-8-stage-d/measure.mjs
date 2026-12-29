import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { makePremiumPlan } from '../../server/test/stage-d-fixture.mjs';
import { premiumWaves } from '../../server/src/services/presentation/design/premium/packages.js';
import { resolveDesignSlide } from '../../server/src/services/presentation/design/resolveSlide.js';
import { renderPlanSchema } from '../../server/src/services/presentation/pptx/pptxRenderer.js';
import { buildCheckpoint } from '../../server/src/services/presentation/presentationSnapshots.js';
import { refinementPlan } from '../../server/test/stage-d-refinement-fixture.mjs';
import { stageEDense, stageESequence } from '../../server/test/stage-e-fixture.mjs';
import { makeStageF } from '../../server/test/stage-f-fixture.mjs';

const refinement = process.env.SLIDEFORGE_STAGE_D_PROFILE === 'refinement';
const advanced = process.env.SLIDEFORGE_STAGE_D_PROFILE === 'stage-e';
const visualization = process.env.SLIDEFORGE_STAGE_D_PROFILE === 'stage-f';
const visualSample = visualization && makeStageF();
const visualSlides = visualization && Object.values(visualSample).flatMap(({ slides }) => slides);
const all = premiumWaves.flat().map((theme) =>
  (advanced ? stageESequence(theme, {}, true) : refinement ? refinementPlan(theme, {}, true) : makePremiumPlan(theme)).slides);
const samples = visualization ? {
  'native-charts': visualSample['native-chart-atlas'].slides,
  'visualizations-24': Array.from({ length: 24 }, (_, i) => visualSlides[(i * 7) % visualSlides.length]),
  'mixed-60': Array.from({ length: 60 }, (_, i) => visualSlides[i % visualSlides.length]),
} : {
  small: all[0].filter(({ type }) => ['title', 'text', 'chart', 'image', 'conclusion'].includes(type)),
  'text-24': Array.from({ length: 24 }, (_, i) => all[i % all.length][4]),
  'data-24': Array.from({ length: 24 }, (_, i) => all[i % all.length][[7, 8, 14][i % 3]]),
  'image-24': Array.from({ length: 24 }, (_, i) => all[i % all.length][12]),
  'mixed-60': Array.from({ length: 60 }, (_, i) => all[i % all.length][i % 15]),
  ...(advanced && { 'dense-continuation': stageEDense({}, { accepted: true }).slides }),
};

async function benchmark(profile) {
  const inputs = samples[profile].map((item, index) => ({
    ...structuredClone(item), slideNumber: index + 1,
    design: { ...item.design, slideId: item.design.material?.page ? item.design.slideId : randomUUID() },
  }));
  const plan = renderPlanSchema.parse({ title: `${visualization ? 'Stage F' : 'Stage D'}: ${profile}`, estimatedSlideCount: inputs.length, slides: inputs });
  const times = [];
  for (let i = 0; i < 12; i += 1) {
    const start = performance.now();
    plan.slides.forEach((slide) => resolveDesignSlide(slide, plan));
    if (i >= 2) times.push(performance.now() - start);
  }
  const fileId = '700000000000000000000001';
  const checkpoint = buildCheckpoint({ plan, sourceFiles: [fileId] }, [
    { fileId, documentId: '710000000000000000000001', processingRevision: 1, updatedAt: null },
  ], { reason: 'named', name: 'Resource probe', required: true });
  const start = performance.now();
  const output = await new Promise((done, fail) => {
    const worker = new Worker(new URL('../../server/src/services/presentation/pptx/pptxWorker.js', import.meta.url), {
      workerData: { input: { presentationPlan: plan }, maxFileSizeBytes: 40 * 1024 * 1024 },
    });
    worker.once('message', done);
    worker.once('error', fail);
    worker.once('exit', (code) => { if (code) fail(new Error(`Worker exit ${code}`)); });
  });
  const renderAndValidateMs = Math.round(performance.now() - start);
  assert.equal(output.validation.ok, true, output.validation.errors.join('\n'));
  const requestBytes = Buffer.byteLength(JSON.stringify({ presentationPlan: plan, planVersion: 0 }));
  const checkpointBytes = Buffer.byteLength(JSON.stringify(checkpoint));
  const pptxBytes = output.result.buffer.byteLength;
  assert.ok(requestBytes <= 1_048_576 && checkpointBytes <= 524_288 && pptxBytes <= 41_943_040);
  times.sort((a, b) => a - b);
  return {
    profile, slides: inputs.length, medianResolveMs: +(times[5]).toFixed(1), maxWarmResolveMs: +times.at(-1).toFixed(1),
    renderAndValidateMs, requestBytes, checkpointBytes, pptxBytes,
    peakProcessWithWorkerMiB: +(process.resourceUsage().maxRSS / 1024).toFixed(1),
  };
}

if (process.argv[2]) {
  process.stdout.write(JSON.stringify(await benchmark(process.argv[2])));
} else {
  const results = Object.keys(samples).map((profile) => {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), profile], { encoding: 'utf8', timeout: 120_000 });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  });
  const destination = visualization ? '../phase-8-stage-f/measurements.json'
    : advanced ? '../phase-8-stage-e/measurements.json'
    : refinement ? '../phase-8-stage-d-refinement/measurements.json' : 'measurements.json';
  await writeFile(new URL(destination, import.meta.url), JSON.stringify({ node: process.version, platform: process.platform, results }, null, 2));
  console.table(results);
}
