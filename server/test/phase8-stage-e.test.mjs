import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAN_SLIDE_TYPES } from '../src/config/constants.js';
import { editedPlanSchema } from '../src/validators/planEditingSchemas.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { advancedLayouts, advancedRegistry } from '../src/services/presentation/design/advanced/catalog.js';
import { proposeContinuation, reviewSequence } from '../src/services/presentation/design/advanced/review.js';
import { premiumRegistry, premiumWaves } from '../src/services/presentation/design/premium/packages.js';
import { checkResolvedLayout, measureResolvedElements } from '../src/services/presentation/quality/qualityLayout.js';
import { measurePresentationQuality } from '../src/services/presentation/quality/qualityEngine.js';
import { QUALITY_RULES } from '../src/services/presentation/quality/qualityRules.js';
import { stageEAtlas, stageEDense, stageEPlan, stageESequence } from './stage-e-fixture.mjs';

const themes = premiumWaves.flat();
const resolve = (plan) => plan.slides.map((slide) => resolveDesignSlide(slide, plan));

test('the immutable Stage E index retains every semantic type and uses the exact Stage D.1 theme tokens', () => {
  const signatures = [];
  for (const id of themes) {
    const plan = editedPlanSchema.parse(stageESequence(id));
    const { theme } = plan.slides[0].design;
    assert.equal(advancedRegistry.theme(theme), premiumRegistry.theme(theme));
    assert.deepEqual([...plan.slides.map(({ type }) => type)].sort(), [...PLAN_SLIDE_TYPES].sort());
    assert.ok(PLAN_SLIDE_TYPES.every((type) => advancedLayouts(theme, type).length));
    assert.ok(advancedLayouts(theme, 'text').every((layout) => Object.isFrozen(layout.advanced.requirements)));
    signatures.push(JSON.stringify(resolve(plan).map(({ elements }) => elements.map(({ kind, box }) => [kind, box]))));
  }
  assert.equal(new Set(signatures).size, 11);
});

test('all registered families have a successful native exemplar and stable, in-bounds layout', () => {
  const atlas = editedPlanSchema.parse(stageEAtlas());
  const scenes = resolve(atlas);
  assert.deepEqual(scenes, resolve(atlas));
  assert.equal(new Set(scenes.map(({ composition }) => composition)).size, 24);
  assert.deepEqual(scenes.flatMap(({ diagnostics }) => diagnostics), []);
  for (const [i, scene] of scenes.entries()) {
    assert.equal(new Set(scene.elements.map(({ id }) => id)).size, scene.elements.length);
    const issues = [];
    checkResolvedLayout(scene, measureResolvedElements(scene), i + 1, (rule) => issues.push(rule));
    assert.deepEqual(issues, [], scene.layout.id);
  }
  const diptych = scenes[7];
  assert.deepEqual(diptych.elements.filter(({ kind }) => kind === 'image').map(({ asset }) => asset.id),
    ['repair-lamp', 'repair-lamp-mono']);
  assert.notDeepEqual(diptych.elements.find(({ slot }) => slot === 'hero').crop,
    diptych.elements.find(({ slot }) => slot === 'hero-secondary').crop);
  const unavailable = resolveDesignSlide(atlas.slides[7], atlas, { hasPicture: (id) => id !== 'repair-lamp-mono' });
  assert.ok(unavailable.comparison.candidates[0].reasons.some(({ code }) => code === 'MISSING_ASSET'));
  assert.ok(unavailable.diagnostics.some(({ code }) => code === 'UNDISPLAYED_ASSET'));
  const orphanCaption = structuredClone(atlas);
  delete orphanCaption.slides[7].design.asset;
  assert.equal(editedPlanSchema.safeParse(orphanCaption).success, false);
  const dashboard = scenes[16];
  const chart = dashboard.elements.find(({ kind }) => kind === 'chart');
  assert.deepEqual(chart.data.series, atlas.slides[16].chartData.series);
  assert.ok(chart.box.h * (1 - chart.plot.y - chart.plot.h) >= .36, 'Compact plot reserves space for its native category labels.');
  assert.deepEqual(dashboard.elements.find(({ kind }) => kind === 'table').data, atlas.slides[16].tableData);
  assert.ok(dashboard.elements.find(({ slot }) => slot === 'footer').text.includes('pilot-log.csv'));
});

test('plain prose does not authorize a semantic role or a quantitative claim; fallback keeps the saved override', () => {
  const atlas = stageEAtlas();
  const pair = structuredClone(atlas.slides[10]);
  delete pair.design.material;
  pair.bodyContent = 'Before: 27%. After: 54%. Owner: Alex.';
  pair.textPlacement = { title: { x: .4, y: .9, w: .3, h: .04, align: 'left' } };
  const saved = structuredClone(pair);
  const result = resolveDesignSlide(pair, atlas);
  assert.deepEqual(pair, saved);
  assert.equal(result.comparison.fallback, true);
  assert.ok(result.comparison.candidates[0].reasons.some(({ code }) => code === 'MISSING_STRUCTURE'));
  assert.ok(result.diagnostics.some(({ code }) => code === 'INCOMPATIBLE_OVERRIDE'));
  assert.ok(result.elements.some(({ text }) => text === pair.bodyContent));
  assert.equal(result.elements.some(({ role }) => role === 'metric'), false);
});

test('continuation is bounded, preview-only, preserves complete order and makes no arbitrary splits', () => {
  const dense = stageEDense();
  const before = structuredClone(dense);
  const narrative = proposeContinuation(dense, 0);
  assert.ok(narrative.pages.length > 1);
  assert.deepEqual(dense, before);
  const first = dense.slides[0];
  assert.equal(narrative.pages[0].design.slideId, first.design.slideId);
  assert.equal(narrative.pages.map(({ bodyContent }) => bodyContent).join(''), first.bodyContent);
  assert.deepEqual(narrative.pages.flatMap(({ keyPoints }) => keyPoints), first.keyPoints);
  assert.equal(narrative.pages[0].speakerNotes, first.speakerNotes);
  for (const page of narrative.pages) assert.deepEqual(page.sourceReferences, first.sourceReferences);
  const table = proposeContinuation(dense, 1);
  assert.ok(table.pages.length > 1);
  assert.deepEqual(table.pages.flatMap(({ tableData }) => tableData.rows), dense.slides[1].tableData.rows);
  assert.ok(table.pages.every(({ tableData }) => tableData.header === dense.slides[1].tableData.header));
  assert.equal(proposeContinuation(dense, 0, { maxSlides: dense.slides.length }).plan, null);
  assert.equal(proposeContinuation(dense, 2).plan, null);
  assert.equal(proposeContinuation(narrative.plan, 0).plan, null);
  const noBoundary = structuredClone(dense);
  noBoundary.slides[0].bodyContent = 'Unbreakable'.repeat(100);
  noBoundary.slides[0].keyPoints = [];
  assert.equal(proposeContinuation(noBoundary, 0).plan, null);
  const accepted = editedPlanSchema.parse(stageEDense({}, { accepted: true }));
  assert.equal(accepted.slides.length, 11);
  assert.ok(resolve(accepted).slice(0, 6).every(({ diagnostics }) => diagnostics.length === 0));
});

test('deck rhythm detects separated runs, suggests only eligible changes and respects deliberate repetition in Quality', () => {
  const atlas = stageEAtlas();
  const [statement, article] = atlas.slides;
  const plan = stageEPlan(Array.from({ length: 8 }, (_, i) => i === 3 ? statement
    : { ...article, design: { ...article.design, slideId: globalThis.crypto.randomUUID() } }), 'Rhythm');
  const runs = reviewSequence(plan);
  assert.deepEqual(runs.map(({ start, end }) => [start, end]), [[0, 2], [4, 7]]);
  assert.ok(runs.every(({ alternatives }) => alternatives.length > 0 && alternatives.every(({ candidate }) => candidate.eligible)));
  for (const slide of plan.slides.filter(({ type }) => type === 'text')) slide.design.material = { consistency: 'finance' };
  assert.deepEqual(reviewSequence(plan), []);
  assert.equal(Object.keys(QUALITY_RULES).length, 33);
  assert.ok(!measurePresentationQuality({ plan }).findings.some(({ issueType }) => issueType === 'repeated-layout'));
});

test('control and genre plans keep the evidence native across all 11 themes', () => {
  for (const theme of themes) for (const genre of [false, true]) {
    const plan = editedPlanSchema.parse(stageESequence(theme, {}, genre));
    const scenes = resolve(plan);
    assert.deepEqual(scenes[7].elements.find(({ kind }) => kind === 'chart').data.series, plan.slides[7].chartData.series);
    assert.ok(scenes[7].elements.find(({ slot }) => slot === 'footer').text.includes(plan.slides[7].chartData.source.fileName));
    assert.deepEqual(scenes[8].elements.find(({ kind }) => kind === 'table').data.rows, plan.slides[8].tableData.rows);
    assert.deepEqual(measurePresentationQuality({ plan }).findings.filter(({ issueType }) =>
      ['element-overlap', 'element-outside-bounds', 'element-exceeds-bounds'].includes(issueType)), [], `${theme}/${genre}`);
  }
});
