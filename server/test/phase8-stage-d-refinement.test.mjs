import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAN_SLIDE_TYPES } from '../src/config/constants.js';
import { editedPlanSchema } from '../src/validators/planEditingSchemas.js';
import { measurePresentationQuality } from '../src/services/presentation/quality/qualityEngine.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { premiumRegistry, premiumWaves } from '../src/services/presentation/design/premium/packages.js';
import { makePremiumPlan, premiumVersions } from './stage-d-fixture.mjs';
import { refinementPlan } from './stage-d-refinement-fixture.mjs';

const themes = premiumWaves.flat();

test('refined packages coexist with the exact older versions and keep stable compatible slots', () => {
  for (const id of themes) {
    const old = makePremiumPlan(id);
    const next = refinementPlan(id, { uuid: (() => {
      const slideIds = old.slides.map(({ design }) => design.slideId);
      return () => slideIds.shift();
    })() });
    const { design } = next.slides[0];
    assert.equal(design.theme.version, premiumVersions[id] + 1);
    const current = premiumRegistry.theme(design.theme);
    const previous = premiumRegistry.theme(old.slides[0].design.theme);
    assert.equal(current.preferences.length, 17);
    assert.ok(current.preferences.every(({ version }) => version === 2));
    assert.ok(previous.preferences.every(({ version }) => version === 1));
    assert.ok(Object.isFrozen(current.typography));
    for (const [index, slide] of next.slides.entries()) {
      const priorTitle = resolveDesignSlide(old.slides[index], old).elements.find(({ slot }) => slot === 'title');
      const revisedTitle = resolveDesignSlide(slide, next).elements.find(({ slot }) => slot === 'title');
      assert.equal(priorTitle.id, revisedTitle.id);
    }
    const mismatch = structuredClone(next);
    mismatch.slides[0].design.layout.version = 1;
    assert.equal(editedPlanSchema.safeParse(mismatch).success, false);
  }
});

test('common and genre-specific samples retain clean native layouts and exact evidence', () => {
  for (const genre of [false, true]) {
    const signatures = new Set();
    for (const id of themes) {
      const plan = editedPlanSchema.parse(refinementPlan(id, {}, genre));
      assert.deepEqual(plan.slides.map(({ type }) => type).sort(), [...PLAN_SLIDE_TYPES].sort());
      const scenes = plan.slides.map((slide) => resolveDesignSlide(slide, plan));
      assert.deepEqual(scenes.flatMap(({ diagnostics }) => diagnostics), [], `${id}/${genre}`);
      const { findings } = measurePresentationQuality({ plan });
      assert.deepEqual(findings.filter(({ issueType }) => ['element-overlap', 'element-exceeds-bounds'].includes(issueType)), []);
      const chart = scenes[7].elements.find(({ kind }) => kind === 'chart');
      assert.deepEqual(chart.data.series, plan.slides[7].chartData.series);
      assert.ok(scenes[7].elements.find(({ slot }) => slot === 'footer').text.includes(plan.slides[7].chartData.source.fileName));
      assert.deepEqual(scenes[8].elements.find(({ kind }) => kind === 'table').data.rows, plan.slides[8].tableData.rows);
      signatures.add(JSON.stringify([0, 2, 4, 7, 12, 13].map((i) => scenes[i].elements.map(({ kind, box }) => [kind, box]))));
    }
    assert.equal(signatures.size, themes.length);
  }
});

test('static display faces, an explicit portable profile, script fallback, and unavailable art resolve deterministically', () => {
  for (const id of themes) {
    const plan = refinementPlan(id);
    const slide = plan.slides[0];
    const display = (input) => resolveDesignSlide(input, plan).elements.find(({ slot }) => slot === 'title').typography;
    assert.notEqual(display(slide).face, display(slide).fallback, id);
    assert.equal(display({ ...slide, design: { ...slide.design, fontProfile: 'portable' } }).face, display(slide).fallback, id);
    assert.equal(display({ ...slide, title: '日本語の発表資料' }).face, 'Yu Gothic');
    if (slide.design.asset) {
      const fallback = resolveDesignSlide(slide, plan, { pictureAvailable: false });
      assert.equal(fallback.layout.version, 2);
      assert.equal(fallback.fallback.reason, 'MISSING_ASSET');
    }
  }
  const old = makePremiumPlan('atelier');
  old.slides[0].design.asset.id = 'terra';
  assert.equal(editedPlanSchema.safeParse(old).success, false);
});
