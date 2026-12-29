import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { designRequestSchema, reviewDesignRequestSchema } from '../src/services/presentation/designIntelligence/contract.js';
import { manualDesign, manualLayoutOptions } from '../src/services/presentation/designIntelligence/manualDesign.js';
import { recommendDesign } from '../src/services/presentation/designIntelligence/recommend.js';
import { contrast } from '../src/services/presentation/design/designRegistry.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { pinE, stageEPlan } from './stage-e-fixture.mjs';
import { mongoBinary, startStageH, until } from './stage-h-fixture.mjs';

const narrative = () => pinE({
  type: 'text', title: 'A small pilot', bodyContent: 'The project tracks requests at two sites.',
  subtitle: 'One field study', keyPoints: ['Receive each request.', 'Record the date.', 'Review the logs.'],
  speakerNotes: 'Keep the original count intact.', sourceReferences: [],
  design: { slideId: randomUUID(), theme: { id: 'boardroom', version: 2 } },
}, 'reading');
const rowFor = (slides) => ({ _id: 'test', planVersion: 12, visualStyle: 'professional', plan: stageEPlan(slides, 'Pilot') });

test('design input accepts only approved, versioned treatments', () => {
  assert.ok(designRequestSchema.safeParse({ mode: 'standard', standardTheme: 'dark' }).success);
  for (const input of [
    { mode: 'automatic', standardTheme: 'dark' }, { mode: 'preferred', preferredTheme: 'minimal' },
    { mode: 'standard', brief: { density: 'balanced' } },
  ]) assert.ok(!designRequestSchema.safeParse(input).success, JSON.stringify(input));
  for (const manual of [
    { kind: 'theme', theme: 'unknown' }, { kind: 'layout', slideNumber: 1, layout: { id: 'reading' } },
    { kind: 'variation', slideNumber: 1, typography: 'Custom Font', accent: 'theme' },
    { kind: 'variation', slideNumber: 1, typography: 'theme', accent: '112233', density: 'tight' },
    { kind: 'layout', slideNumber: 1, layout: { id: 'e-boardroom-reading', version: 1, x: .15 } },
  ]) assert.ok(!reviewDesignRequestSchema.safeParse({ planVersion: 0, manual }).success, JSON.stringify(manual));
});

test('manual designs retain editable identities and reject overrides, fallback layouts and unsupported evidence changes', () => {
  const row = rowFor([narrative()]);
  const slide = row.plan.slides[0];
  const options = manualLayoutOptions({ row, slideNumber: 1, assets: [] });
  assert.ok(options.typography && options.accent);
  assert.deepEqual(options.densities, ['theme', 'compact', 'spacious']);
  const priorScene = resolveDesignSlide(slide, row.plan);
  const run = (operation, input = row) => manualDesign({ row: input, operation, assets: [] });
  const variant = run({ kind: 'variation', slideNumber: 1, typography: 'portable', accent: 'neutral', density: 'compact' });
  assert.deepEqual(variant.plan.slides[0].sourceReferences, slide.sourceReferences);
  const afterScene = resolveDesignSlide(variant.plan.slides[0], variant.plan);
  const afterFlow = afterScene.elements.filter(({ flowItem }) => flowItem);
  const beforeFlow = priorScene.elements.filter(({ flowItem }) => flowItem);
  assert.deepEqual(afterFlow.map(({ id }) => id), beforeFlow.map(({ id }) => id));
  assert.ok(afterFlow.at(-1).box.y < beforeFlow.at(-1).box.y);
  for (const { color } of afterScene.elements.filter(({ kind }) => kind === 'text')) assert.ok(contrast(color, afterScene.background) >= 4.5);
  assert.equal(priorScene.elements[0].color, resolveDesignSlide(slide, row.plan).elements[0].color);
  const switched = run({ kind: 'theme', theme: 'swiss-grid' });
  assert.equal(switched.plan.slides[0].design.slideId, slide.design.slideId);
  assert.throws(() => run({ kind: 'theme', theme: 'dark' }), /cannot replace premium pins/);
  assert.throws(() => run({ kind: 'layout', slideNumber: 1, layout: { id: 'e-boardroom-plot', version: 1 } }), /cannot use/);
  const override = { ...slide, textPlacement: { title: { x: .12, y: .65, w: .32, h: .12, align: 'left' } } };
  const blocked = rowFor([{ ...slide }, { ...override, design: { ...slide.design, slideId: randomUUID() } }]);
  assert.throws(() => run({ kind: 'theme', theme: 'swiss-grid' }, blocked), /Slide 2 cannot use/);
  assert.equal(blocked.plan.slides[0].design.theme.id, 'boardroom');
  assert.throws(() => run({ kind: 'theme', theme: 'swiss-grid' }, rowFor([
    { ...slide, design: undefined, type: 'chart' },
  ])), /Slide 1 cannot use/);
});

test('creation density and content preference reach deterministic recommendations', async () => {
  const { design, ...slide } = narrative();
  const row = rowFor([slide]);
  const base = { row, assets: [], documents: [], deterministic: true };
  const compact = await recommendDesign({ ...base, request: {
    mode: 'preferred', preferredTheme: 'boardroom', brief: { density: 'detailed', visualPreference: 'typographic' },
  } });
  assert.equal(compact.plan.slides[0].design.customization.density, 'compact');
  assert.equal(compact.summary.brief.supplied.visualPreference, 'typographic');
  const shorter = rowFor([{ ...slide, keyPoints: slide.keyPoints.slice(0, 2) }]);
  const spacious = await recommendDesign({ ...base, row: shorter, request: { mode: 'automatic', brief: { density: 'concise' } } });
  assert.equal(spacious.summary.theme, 'venture');
  assert.equal(spacious.plan.slides[0].design.customization.density, 'spacious');
});

test('manual review is owner-only, atomic and fenced by saved revision and sources',
  { skip: !mongoBinary, timeout: 35_000 }, async (t) => {
    process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES = '1';
    t.after(() => { delete process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES; });
    const db = await startStageH(t);
    const { route, plan, document } = await db.createDeck();
    const change = { planVersion: 0, manual: { kind: 'theme', theme: 'minimal' } };
    const review = `${route}/design-recommendation`;
    assert.equal((await db.request('POST', review, change, db.stranger)).status, 404);
    assert.equal((await db.request('GET', `${route}/design-layouts?planVersion=0&slideNumber=1`, undefined, db.stranger)).status, 404);
    const request = await db.request('POST', review, change);
    assert.equal(request.status, 202);
    const proposal = await until(async () => (await db.request('GET', `${review}?preview=1`)).data, ({ status }) => status === 'ready');
    assert.equal(proposal.previewStyle, 'minimal');
    assert.deepEqual(proposal.preview, plan);
    assert.equal((await db.request('POST', `${review}/${request.data.id}/accept`, { planVersion: 1 })).status, 409);
    await db.DocumentContent.updateOne({ _id: document._id }, { $inc: { processingRevision: 1 } });
    assert.equal((await db.request('POST', `${review}/${request.data.id}/accept`, { planVersion: 0 })).status, 409);
    assert.equal((await db.request('GET', route)).data.presentation.visualStyle, 'professional');
    const retry = await db.request('POST', review, change);
    assert.equal(retry.status, 202);
    await until(async () => (await db.request('GET', review)).data, ({ status }) => status === 'ready');
    const decisions = await Promise.all(Array.from({ length: 2 }, () =>
      db.request('POST', `${review}/${retry.data.id}/accept`, { planVersion: 0 })));
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
    const accepted = decisions.find(({ status }) => status === 200).data;
    assert.equal(accepted.presentation.visualStyle, 'minimal');
    assert.equal(accepted.presentation.planVersion, 1);
    assert.equal(accepted.quality.status, 'queued');
    const { versions } = (await db.request('GET', `${route}/versions`)).data;
    assert.equal(versions.filter(({ reason }) => reason === 'before-design').length, 1);
  });
