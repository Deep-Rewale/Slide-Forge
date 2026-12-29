import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { PLAN_SLIDE_TYPES } from '../src/config/constants.js';
import { editedPlanSchema } from '../src/validators/planEditingSchemas.js';
import { createDesignRegistry, DESIGN_POLICY, PREMIUM_POLICY } from '../src/services/presentation/design/designRegistry.js';
import { registryFor } from '../src/services/presentation/design/designCatalog.js';
import { premiumWaves } from '../src/services/presentation/design/premium/packages.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { measurePresentationQuality } from '../src/services/presentation/quality/qualityEngine.js';
import { renderPresentation } from '../src/services/presentation/pptx/pptxRenderer.js';
import { validateGeneratedPptx } from '../src/services/presentation/pptx/pptxValidation.js';
import { snapshotHash } from '../src/services/presentation/presentationSnapshots.js';
import { makePremiumPlan, fallbackPlan, premiumVersions } from './stage-d-fixture.mjs';

const ids = premiumWaves.flat();
const registry = registryFor(PREMIUM_POLICY);
const published = {
  boardroom: '91f260af6a1dd6ea851bcc53f03017eb03ecb83c25dac0a26c021f3846ea74ef',
  'swiss-grid': '771317b1d32db36d9dc1c16446cb828ebaa7abff827f5f41a82a4224597264de',
  'data-intelligence': '08bc97ce2d3a948bb22f8a196f60e52872768c38de304c7e6f0bd4844695ead4',
  cinematic: 'd7582d958ce2ff75f35a2d17b8e68261726905ba15d8334a0802a24938d1bbae',
  venture: 'f9e41efaefaa043aa4fea1c94e1b39532a9dc4952db48eddd879e08ecbac1df6',
  dispatch: '3c59850acd65e96058f0b22a302a62f33cd8d504d04754aec8130d1296486675',
  'research-folio': '7cac032a9a3848b8d5511e20d8aeff6f960f4eba065df0dc5e3cb3141cb1f171',
  'obsidian-systems': '5026bd809d93a52968824fefb18e76305aacf7c290baf776808111b4aba13459',
  'studio-pop': '0a453a61fcbf921bf8a4c9193ba1b98d0aef349145aecf87500bab654d24083b',
  atelier: 'e0e9a6b8a8cd65bfe176944cf4a9b69de5dfcb64f352c5fd46138697aee5a168',
  'campaign-signal': 'b1ec8bf8456c18c7565beb791a787858b8c985b29372186a19d6bfaf30db78b2',
};

test('premium registry versions are immutable, type-complete and separated from Stage C', async () => {
  if (!process.env.SLIDEFORGE_STAGE_D_WAVE) assert.deepEqual([...ids].sort(), Object.keys(premiumVersions).sort());
  for (const id of ids) {
    const plan = makePremiumPlan(id);
    assert.deepEqual([...new Set(plan.slides.map(({ type }) => type))].sort(), [...PLAN_SLIDE_TYPES].sort());
    assert.equal(editedPlanSchema.safeParse(plan).success, true);
    const { design } = plan.slides[0];
    const theme = registry.theme(design.theme);
    assert.equal(snapshotHash([theme, ...theme.preferences.map(registry.layout)]), published[id]);
    assert.throws(() => { theme.color.background = '000000'; }, TypeError);
    assert.throws(() => { registry.layout(design.layout).slots[0].box.x = 1; }, TypeError);
    assert.equal(registryFor(DESIGN_POLICY).theme(design.theme), undefined);
  }
  const switched = makePremiumPlan('data-intelligence');
  switched.slides[0].design.theme.version = 1;
  assert.equal(editedPlanSchema.safeParse(switched).success, false);
  switched.slides[0].design.theme.version = 2;
  switched.slides[0].design.layout.id = 'data-intelligence-quote';
  assert.equal(editedPlanSchema.safeParse(switched).success, false);
  const image = await readFile(new URL('../src/services/presentation/design/assets/repair-lamp-mono-v1.png', import.meta.url));
  assert.equal(createHash('sha256').update(image).digest('hex'), 'b45af154776b73d83de088f0ed4596d1ceaba20ae1193e188372a99ed8cb5758');

  const boardroom = registry.theme({ id: 'boardroom', version: 1 });
  const expanded = createDesignRegistry({
    layouts: boardroom.preferences.map(registry.layout),
    themes: [boardroom, { ...boardroom, id: 'unrelated' }],
  });
  assert.equal(snapshotHash([expanded.theme(boardroom), ...boardroom.preferences.map(expanded.layout)]), published.boardroom);
});

test('all premium atlases resolve deterministically and preserve distinct core geometry without color', () => {
  const signatures = new Set();
  for (const id of ids) {
    const plan = makePremiumPlan(id);
    const scenes = plan.slides.map((slide) => resolveDesignSlide(slide, plan));
    assert.deepEqual(scenes, structuredClone(plan).slides.map((slide) => resolveDesignSlide(slide, plan)));
    assert.deepEqual(scenes.flatMap(({ diagnostics }) => diagnostics), [], id);
    const { findings } = measurePresentationQuality({ plan });
    assert.deepEqual(findings.filter(({ issueType }) => ['element-overlap', 'element-exceeds-bounds'].includes(issueType)), [], id);
    for (const scene of scenes) {
      assert.equal(new Set(scene.elements.map(({ id }) => id)).size, scene.elements.length);
      assert.ok(scene.elements.some(({ slot }) => slot === 'title'));
    }
    signatures.add(JSON.stringify([0, 2, 4, 7, 13].map((index) => scenes[index].elements
      .map(({ kind, box }) => [kind, box.x, box.y, box.w, box.h]))));
  }
  assert.equal(signatures.size, ids.length);
});

test('non-Latin text and explicit fallbacks retain complete source content and diagnoses', () => {
  const plan = fallbackPlan();
  const [missing, mixed, long, rtl] = plan.slides.map((slide) => resolveDesignSlide(slide, plan));
  assert.equal(missing.fallback.reason, 'MISSING_ASSET');
  assert.equal(missing.elements.some(({ kind }) => kind === 'image'), false);
  assert.equal(mixed.fallback.reason, 'MIXED_UNITS');
  assert.equal(mixed.elements.some(({ kind }) => kind === 'chart'), false);
  assert.deepEqual(mixed.elements.find(({ kind }) => kind === 'table').data.rows[3], ['W4', '62', '50']);
  assert.equal(long.elements.find(({ slot }) => slot === 'title').typography.face, 'Yu Gothic');
  assert.ok(long.overflowNotes.some((note) => note.includes(plan.slides[2].bodyContent)));
  assert.ok(long.elements.some(({ slot }) => slot === 'diagnostic'));
  assert.equal(rtl.elements.find(({ slot }) => slot === 'title').typography.direction, 'rtl');
  const saved = makePremiumPlan('boardroom');
  const title = saved.slides[0];
  const original = resolveDesignSlide(title, saved).elements.find(({ slot }) => slot === 'title');
  title.textPlacement = { title: { x: (original.box.x + .1) / 10, y: original.box.y / 5.625,
    w: (original.box.w - .2) / 10, h: original.box.h / 5.625, align: 'left' } };
  const moved = resolveDesignSlide(title, saved).elements.find(({ slot }) => slot === 'title');
  assert.equal(moved.id, original.id);
  assert.ok(moved.box.x > original.box.x);
  assert.ok(resolveDesignSlide({ ...title, title: 'Unbreakable'.repeat(24), textPlacement: undefined }, saved).diagnostics
    .some(({ code }) => code === 'TEXT_OVERFLOW'));
});

for (const id of ids) {
  test(`${id}: whole deck has native editable objects, data and citations`, async () => {
    const plan = makePremiumPlan(id);
    const { buffer } = await renderPresentation({ presentationPlan: plan });
    const result = await validateGeneratedPptx(buffer, { expectedSlideCount: 15, expectedTitle: plan.title });
    assert.ok(result.ok, result.errors.join('\n'));
    assert.equal(result.info.charts, 1);
    assert.equal(result.info.embeddedWorkbooks, 1);
    assert.ok(result.info.media >= 1);
    const zip = await JSZip.loadAsync(buffer);
    const slide = (n) => zip.file(`ppt/slides/slide${n}.xml`).async('string');
    assert.match(await slide(1), /sf:[a-f0-9-]+\/title/);
    assert.match(await slide(8), /pilot-log\.csv/);
    assert.match(await slide(9), /<a:tbl>[\s\S]+<a:t>62<\/a:t>/);
    assert.match(await slide(13), /<p:pic>/);
  });
}
