import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import { PLAN_SLIDE_TYPES } from '../src/config/constants.js';
import { editedPlanSchema } from '../src/validators/planEditingSchemas.js';
import { createDesignRegistry, layoutPackageSchema, themePackageSchema } from '../src/services/presentation/design/designRegistry.js';
import { designRegistry } from '../src/services/presentation/design/experimentalDesigns.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { checkpointFingerprint, snapshotHash } from '../src/services/presentation/presentationSnapshots.js';
import { checkResolvedLayout, measureResolvedElements } from '../src/services/presentation/quality/qualityLayout.js';
import { measurePresentationQuality } from '../src/services/presentation/quality/qualityEngine.js';
import { QUALITY_RULES } from '../src/services/presentation/quality/qualityRules.js';
import { renderPresentation, renderPlanSchema } from '../src/services/presentation/pptx/pptxRenderer.js';
import { checkSlideObjectIds, isSlidePart, repairPackageObjectIds, repairTableObjectIds } from '../src/services/presentation/pptx/pptxObjectIds.js';
import { validateGeneratedPptx } from '../src/services/presentation/pptx/pptxValidation.js';
import { resolveTheme, STYLE_THEME_MAP } from '../src/services/presentation/pptx/pptxTheme.js';
import { makeStageCPlan } from './stage-c-fixture.mjs';

const parsed = () => renderPlanSchema.parse(makeStageCPlan());
const getSlideXml = (zip, n) => zip.file(`ppt/slides/slide${n}.xml`).async('string');
const partNames = (zip) => Object.keys(zip.files).filter((name) => !zip.files[name].dir);

test('legacy aliases, semantics, checkpoint fingerprint inputs and all three Office atlases stand still', async () => {
  assert.deepEqual(STYLE_THEME_MAP, { professional: 'professional', corporate: 'professional', academic: 'professional',
    modern: 'professional', minimal: 'minimal', clean: 'minimal', dark: 'dark', creative: 'dark' });
  assert.deepEqual(Object.keys(QUALITY_RULES).length, 33);
  assert.equal(PLAN_SLIDE_TYPES.length, 15);
  const plan = editedPlanSchema.parse({ title: 'Legacy', estimatedSlideCount: 1, slides: [
    { type: 'title', title: 'Legacy', slideNumber: 1, textPlacement: { title: { x: 0, y: 0, w: .9, h: .2 } } },
  ] });
  assert.equal(plan.slides[0].textPlacement.title.x, .05);
  assert.equal(resolveDesignSlide(plan.slides[0], plan), null);
  assert.equal(checkpointFingerprint({ plan, visualStyle: 'corporate' }, []), snapshotHash([plan, 'professional', [], []]));
  for (const theme of ['professional', 'minimal', 'dark']) {
    const bytes = await readFile(new URL(`../../artifacts/phase-8-stage-a/decks/atlas-${theme}.pptx`, import.meta.url));
    const before = await JSZip.loadAsync(bytes);
    const after = await JSZip.loadAsync(await repairPackageObjectIds(bytes));
    assert.deepEqual(partNames(after), partNames(before));
    for (const name of partNames(before)) {
      const raw = await before.file(name).async('nodebuffer');
      const corrected = await after.file(name).async('nodebuffer');
      if (!isSlidePart(name)) assert.deepEqual(corrected, raw, name);
      else {
        const omitIds = (text) => text.replace(/<p:cNvPr id="\d+"/g, '<p:cNvPr id="0"');
        assert.equal(omitIds(corrected.toString()), omitIds(raw.toString()), name);
        assert.deepEqual(checkSlideObjectIds(corrected.toString()), []);
      }
    }
    assert.equal(resolveTheme(theme).id, theme);
  }
});

test('published registry versions are immutable and schema/compatibility checks fail closed', () => {
  const plan = makeStageCPlan();
  const { theme, layout } = plan.slides[0].design;
  const pkg = designRegistry.theme(theme);
  const variant = designRegistry.layout(layout);
  assert.throws(() => { pkg.typography.display.office = 'Moved'; }, TypeError);
  assert.throws(() => { variant.slots[0].box.w = 0; }, TypeError);
  assert.equal(themePackageSchema.safeParse({ ...pkg, color: { ...pkg.color, ink: '#oops' } }).success, false);
  assert.equal(layoutPackageSchema.safeParse({ ...variant, overlaps: [['footer', 'chart']] }).success, false);
  assert.throws(() => createDesignRegistry({ themes: [pkg, pkg], layouts: [] }), /twice/);
  assert.throws(() => createDesignRegistry({ themes: [pkg], layouts: [variant] }), /Invalid fallback/);
  for (const edit of [
    (slide) => { slide.design.theme.version = 2; },
    (slide) => { slide.design.layout.id = 'unregistered'; },
    (slide) => { slide.design.policy = 'latest'; },
    (slide) => { slide.design.coordinates = [5, 6]; },
    (slide) => { slide.type = 'metric'; },
    (slide) => { slide.design.asset.version = 2; },
  ]) {
    const candidate = makeStageCPlan();
    edit(candidate.slides[0]);
    assert.equal(editedPlanSchema.safeParse(candidate).success, false);
    assert.equal(renderPlanSchema.safeParse(candidate).success, false);
  }
  plan.slides[1].design.slideId = plan.slides[0].design.slideId;
  assert.equal(editedPlanSchema.safeParse(plan).success, false);
  assert.equal(renderPlanSchema.safeParse(plan).success, false);
});

test('published pins retain their definitions when an unrelated package is registered', async () => {
  const cinemat = designRegistry.theme({ id: 'cinematic', version: 1 });
  const intelligence = designRegistry.theme({ id: 'data-intelligence', version: 1 });
  const layouts = [...cinemat.preferences, ...intelligence.preferences].map(designRegistry.layout);
  const expanded = createDesignRegistry({ layouts, themes: [cinemat, intelligence, { ...intelligence, id: 'unrelated' }] });
  for (const [pkg, digest] of [
    [cinemat, '84076b6bff5ad898483b23c30366298a6be7ff81714d1bd0062ef79f50e77101'],
    [intelligence, 'fe4c49e62be141087a55d9e0432ae0ec80f548c40684aadc14e9309b0e4f2ae6'],
  ]) {
    assert.equal(snapshotHash([expanded.theme(pkg), ...pkg.preferences.map(expanded.layout)]), digest);
  }
  const image = await readFile(new URL('../src/services/presentation/design/assets/repair-lamp-v1.png', import.meta.url));
  assert.equal(createHash('sha256').update(image).digest('hex'), 'df3b858c7387878afb2aac8df81811748120fd2a67e15b0dc7ed34c8ab37ccbf');
});

test('resolves deterministic fitting, identities, roles, crop, citations and compatible placement', () => {
  const plan = parsed();
  const [cover, chart, missing, mixed] = plan.slides;
  const hero = resolveDesignSlide(cover, plan);
  const headline = hero.elements.find(({ slot }) => slot === 'title');
  assert.deepEqual(hero, resolveDesignSlide(structuredClone(cover), plan));
  assert.equal(headline.typography.face, 'Arial');
  assert.equal(headline.typography.preferred, 'Space Grotesk');
  assert.equal(headline.typography.weight, 700);
  assert.equal(headline.readingOrder, 0);
  assert.equal(hero.elements[0].readingOrder, null);
  assert.equal(hero.elements[0].allowBleed, true);
  assert.equal(hero.elements[0].continuity, 'portable-repair-lamp');
  assert.ok(hero.elements[0].crop.y > 0);
  const intertitle = resolveDesignSlide(missing, plan);
  assert.equal(intertitle.layout.id, 'quiet-intertitle');
  assert.equal(intertitle.elements.some(({ kind }) => kind === 'image'), false);
  assert.equal(resolveDesignSlide(cover, plan, { pictureAvailable: false }).fallback.reason, 'MISSING_ASSET');

  const evidence = resolveDesignSlide(chart, plan);
  assert.deepEqual(evidence.elements.find(({ kind }) => kind === 'chart').data.series[0].values, [38, 45, 54, 62]);
  assert.equal(evidence.elements.find(({ slot }) => slot === 'footer').fit.status, 'fit');
  const alternate = resolveDesignSlide(mixed, plan);
  assert.equal(alternate.fallback.reason, 'MIXED_UNITS');
  assert.equal(alternate.elements.some(({ kind }) => kind === 'chart'), false);
  assert.deepEqual(alternate.elements.find(({ slot }) => slot === 'alternate-table').data.rows[3], ['Week 4', '62', '50']);
  const oversizedAxis = structuredClone(chart);
  oversizedAxis.chartData.categories = Array(4).fill('This category will not safely fit in a chart label');
  assert.equal(resolveDesignSlide(oversizedAxis, plan).fallback.reason, 'PLOT_DENSITY');
  const changed = resolveDesignSlide({ ...cover, title: '修理を始める', slideNumber: 6,
    textPlacement: { title: { x: .052, y: .084, w: .75, h: .174, align: 'left' } } }, plan);
  const title = changed.elements.find(({ slot }) => slot === 'title');
  assert.equal(title.id, headline.id);
  assert.ok(Math.abs(title.box.x - .52) < 1e-8);
  assert.equal(title.typography.face, 'Yu Gothic');
  assert.equal(resolveDesignSlide({ ...cover, title: 'مساحة للإصلاح' }, plan).elements
    .find(({ slot }) => slot === 'title').typography.direction, 'rtl');
  const rejected = resolveDesignSlide({ ...cover, textPlacement: { title: { x: .9, y: .5, w: .09, h: .1 } } }, plan);
  assert.equal(rejected.diagnostics[0].code, 'INCOMPATIBLE_OVERRIDE');
  assert.deepEqual(rejected.elements.find(({ slot }) => slot === 'title').box, headline.box);
});

test('Quality accepts precise overlay and bleed pairs; flags accidental collisions, hidden sources, and unreadable text', () => {
  const plan = parsed();
  const baseline = measurePresentationQuality({ plan });
  assert.ok(baseline.findings.some(({ evidence }) => evidence.diagnostic === 'MISSING_ASSET'));
  assert.ok(baseline.findings.some(({ evidence }) => evidence.diagnostic === 'MIXED_UNITS'));
  assert.ok(!baseline.findings.some(({ issueType }) => ['element-overlap', 'element-exceeds-bounds'].includes(issueType)),
    JSON.stringify(baseline.findings));
  const collision = structuredClone(plan);
  collision.slides[0].textPlacement = {
    title: { x: .052, y: .46 / 5.625, w: .84, h: 1.09 / 5.625, align: 'left' },
    subtitle: { x: .052, y: 1.47 / 5.625, w: .84, h: .31 / 5.625, align: 'left' },
  };
  assert.ok(measurePresentationQuality({ plan: collision }).findings.some(({ slideNumber, issueType, evidence }) =>
    slideNumber === 1 && issueType === 'element-overlap' && evidence.elements.join(',') === 'title,subtitle'));
  const cover = plan.slides[0];
  const tooLong = 'Unbreakable'.repeat(24);
  const bad = resolveDesignSlide({ ...cover, title: tooLong, sourceReferences: Array(20).fill(plan.slides[1].sourceReferences[0]) }, plan);
  assert.ok(bad.overflowNotes.some((note) => note.includes(tooLong)));
  const elements = measureResolvedElements(bad);
  const title = elements.find(({ kind }) => kind === 'title');
  title.rect.x = -0.1;
  const subtitle = elements.find(({ kind }) => kind === 'subtitle');
  subtitle.rect = { ...title.rect, x: .052 };
  const findings = [];
  checkResolvedLayout(bad, elements, 1, (type, number, evidence) => findings.push({ type, evidence }));
  assert.ok(findings.some(({ type }) => type === 'element-overlap'));
  assert.ok(findings.some(({ type }) => type === 'element-exceeds-bounds'));
  assert.ok(findings.some(({ evidence }) => evidence.diagnostic === 'HIDDEN_CITATION'));
  assert.ok(findings.some(({ evidence }) => evidence.diagnostic === 'TEXT_OVERFLOW'));
});

test('reproduces the PptxGenJS table collision and changes only the colliding cNvPr', async () => {
  const pptx = new PptxGenJS();
  const slide = pptx.addSlide();
  slide.addText('Object ID 2', { x: 1, y: 1, w: 2, h: 1 });
  slide.addTable([['Native table']], { x: 1, y: 3, w: 2, h: 1 });
  const bytes = await pptx.write({ outputType: 'nodebuffer' });
  const raw = await getSlideXml(await JSZip.loadAsync(bytes), 1);
  assert.deepEqual(checkSlideObjectIds(raw), ['duplicate native object IDs']);
  assert.throws(() => repairTableObjectIds(raw.replace('</p:spTree>', '<a:stCxn id="2"/></p:spTree>')), /ambiguous/);
  const fixed = await repairPackageObjectIds(bytes);
  const xml = await getSlideXml(await JSZip.loadAsync(fixed), 1);
  assert.deepEqual(checkSlideObjectIds(xml), []);
  assert.equal(xml, raw.replace('<p:nvGraphicFramePr><p:cNvPr id="2"', '<p:nvGraphicFramePr><p:cNvPr id="3"'));
  assert.equal((await validateGeneratedPptx(fixed)).ok, true);
  assert.deepEqual(await repairPackageObjectIds(fixed), fixed);
});

test('application export preserves native workbooks, table, editable headline, and focal crop', async () => {
  const plan = parsed();
  const { buffer, warnings } = await renderPresentation({ presentationPlan: plan });
  assert.equal((await validateGeneratedPptx(buffer, { expectedSlideCount: 5 })).ok, true);
  const zip = await JSZip.loadAsync(buffer);
  const opening = await getSlideXml(zip, 1);
  const data = await getSlideXml(zip, 2);
  assert.match(opening, /sf:6cb4fdbe-9419-4b22-8ab0-fcbb12a1b001\/title/);
  assert.match(opening, /Making room for repair/);
  assert.match(opening, /<p:pic>[\s\S]*?<a:srcRect l="0" r="0" t="[1-9]\d+" b="[1-9]\d+"/);
  assert.match(data, /<a:tbl>/);
  assert.match(data, /<a:tcPr[^>]+anchor="ctr"/);
  assert.doesNotMatch(data, /<a:tcPr[^>]+anchor="mid"/);
  assert.match(data, /<c:chart /);
  assert.match(data, /pilot-log\.csv/);
  assert.doesNotMatch(await getSlideXml(zip, 3), /<p:pic>/);
  assert.doesNotMatch(await getSlideXml(zip, 4), /<c:chart /);
  assert.ok(warnings.some(({ code }) => code === 'MISSING_ASSET'));
  const chart = await zip.file(partNames(zip).find((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name))).async('string');
  assert.match(chart, /<c:v>62<\/c:v>/);
  const workbook = partNames(zip).find((name) => name.endsWith('.xlsx'));
  const workbookZip = await JSZip.loadAsync(await zip.file(workbook).async('nodebuffer'));
  assert.match(await workbookZip.file('xl/worksheets/sheet1.xml').async('string'), /<v>62<\/v>/);
});
