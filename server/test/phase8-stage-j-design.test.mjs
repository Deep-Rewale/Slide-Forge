import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { advancedRegistry, signatureLayouts } from '../src/services/presentation/design/advanced/catalog.js';
import { contrast, ADVANCED_POLICY } from '../src/services/presentation/design/designRegistry.js';
import { recommendDesign } from '../src/services/presentation/designIntelligence/recommend.js';
import { premiumThemeIds, themePin } from '../src/services/presentation/designIntelligence/contract.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { visualFrame } from '../src/services/presentation/design/visualization/catalog.js';
import { stageEPlan } from './stage-e-fixture.mjs';

test('all premium themes offer fit-checked bookends and readable full-width evidence', async () => {
  for (const themeId of premiumThemeIds) {
    const theme = themePin(themeId);
    const row = { _id: 'stage-j', planVersion: 4, plan: stageEPlan([
      { type: 'title', title: 'A clear proposition', subtitle: 'Purpose and scope' },
      { type: 'conclusion', title: 'Approve the next pilot', keyPoints: ['Review the results.', 'Report the decision.'] },
    ].map((slide) => ({ bodyContent: '', keyPoints: [], sourceReferences: [], ...slide })), 'Review') };
    const result = await recommendDesign({ row, assets: [], documents: [], deterministic: true,
      request: { mode: 'preferred', preferredTheme: themeId } });
    assert.deepEqual(result.plan.slides.map(({ design }) => design?.layout.id),
      [`j-${themeId}-opening`, `j-${themeId}-conclusion`], themeId);
    for (const slide of result.plan.slides) {
      const scene = resolveDesignSlide(slide, result.plan);
      assert.deepEqual(scene.diagnostics, [], themeId);
      assert.ok(scene.elements.filter(({ kind }) => kind === 'text').every(({ color }) => contrast(color, scene.background) >= 4.5));
    }
    const chart = signatureLayouts(theme, 'chart')[0];
    assert.ok(chart.slots.find(({ name }) => name === 'chart').box.w > 8);
    assert.equal(chart.fallback.id, `e-${themeId}-ledger`);
  }
});

test('new versions retain a saved title identity and leave existing requests and fallbacks readable', () => {
  const theme = themePin('boardroom');
  const layout = { id: 'e-boardroom-statement', version: 1 };
  const design = { slideId: randomUUID(), policy: ADVANCED_POLICY, theme, layout };
  const slide = { type: 'title', title: 'A clear proposition', bodyContent: '', keyPoints: [], sourceReferences: [], design };
  const plan = stageEPlan([slide], 'Review');
  const prior = resolveDesignSlide(plan.slides[0], plan);
  assert.deepEqual(prior.layout, layout);
  assert.ok(Object.isFrozen(advancedRegistry.layout(layout).slots));
  const versioned = { ...plan.slides[0], design: { ...design, layout: { id: 'j-boardroom-opening', version: 1 } } };
  const current = resolveDesignSlide(versioned, plan);
  assert.equal(prior.elements.find(({ slot }) => slot === 'title').id, current.elements.find(({ slot }) => slot === 'title').id);
  assert.notEqual(prior.background, current.background);
  const crowded = resolveDesignSlide({ ...versioned, title: 'Detail '.repeat(35) }, plan);
  assert.equal(crowded.comparison.fallback, true);
  assert.ok(!crowded.layout.id.startsWith('j-'));
});

test('clear-link diagram pins preserve the authored edges and leave text clearance', () => {
  const theme = themePin('boardroom');
  const design = { slideId: randomUUID(), policy: ADVANCED_POLICY, theme, layout: visualFrame(theme),
    visualization: { version: 1, kind: 'diagram', family: 'horizontal',
      nodes: [{ id: 'first', role: 'input', label: 'Move the evening collection to East' },
        { id: 'second', role: 'output', label: 'Review missed cutoffs weekly' }],
      edges: [{ id: 'handoff', from: 'first', to: 'second' }] },
  };
  const plan = stageEPlan([{ type: 'process', title: 'Review the workflow', design, keyPoints: [], sourceReferences: [] }], 'Review');
  const slide = plan.slides[0];
  const old = resolveDesignSlide(slide, plan);
  const updated = resolveDesignSlide({ ...slide, design: { ...design, layout: visualFrame(theme, 2) } }, plan);
  const edge = (scene) => scene.elements.find(({ relationship }) => relationship);
  const label = (scene) => scene.elements.find(({ id }) => id.endsWith('/node-second'));
  assert.deepEqual(edge(old).relationship, edge(updated).relationship);
  assert.equal(edge(old).id, edge(updated).id);
  assert.ok(label(updated).box.x - edge(updated).box.x - edge(updated).style.dx > .10);
  assert.deepEqual(updated.diagnostics, []);
});

test('contrast plot revisions retain the series, citation and chart identity', () => {
  for (const themeId of ['boardroom', 'data-intelligence']) {
    const theme = themePin(themeId);
    const [improved, previous] = signatureLayouts(theme, 'chart');
    assert.equal(improved.version, 2);
    assert.equal(previous.version, 1);
    const design = {
      slideId: randomUUID(), policy: ADVANCED_POLICY, theme, layout: { id: previous.id, version: previous.version },
      evidence: { period: 'Pilot', units: [{ series: 'Pilot', unit: 'count' }, { series: 'Baseline', unit: 'count' }] },
      visualization: { version: 1, kind: 'chart', form: 'grouped-column' },
    };
    const plan = stageEPlan([{ type: 'chart', title: 'The pilot and baseline', design,
      chartData: { title: 'Units', categories: ['January', 'February'],
        series: [{ name: 'Pilot', values: [8, 13] }, { name: 'Baseline', values: [7, 9] }] },
      keyPoints: [], sourceReferences: [] }], 'Review');
    const slide = plan.slides[0];
    const chart = (draft) => resolveDesignSlide(draft, plan).elements.find(({ kind }) => kind === 'chart');
    const old = chart(slide);
    const next = chart({ ...slide, design: { ...design, layout: { id: improved.id, version: improved.version } } });
    assert.equal(old.id, next.id);
    assert.deepEqual(old.data, next.data);
    assert.deepEqual(old.sourceReferences, next.sourceReferences);
    assert.ok(contrast(...next.style.series.slice(0, 2)) > 2);
    assert.ok(contrast(...next.style.series.slice(0, 2)) > contrast(...old.style.series.slice(0, 2)));
    assert.ok(next.style.series.slice(0, 2).every((color) => contrast(color, next.style.fill) >= 3));
  }
});
