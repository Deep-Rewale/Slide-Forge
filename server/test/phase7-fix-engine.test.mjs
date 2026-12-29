import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { analyzePresentationQuality, measurePresentationQuality } from '../src/services/presentation/quality/qualityEngine.js';
import { planQualityFixes, proposeQualityFix } from '../src/services/presentation/quality/qualityFixEngine.js';
import { qualityFixOperationSchema, applyQualityFixesSchema } from '../src/validators/qualityFixSchemas.js';
import { constrainBox } from '../src/services/presentation/planEditing.js';
import { previewLayout } from '../src/services/presentation/previewLayout.js';
import { renderPresentation } from '../src/services/presentation/pptx/pptxRenderer.js';
import { makeFixPlan, theme } from './quality-fix-fixtures.mjs';

const analyze = (plan) => analyzePresentationQuality({
  presentationId: '500000000000000000000001', presentationVersion: 2, visualStyle: theme.id, plan, now: 0,
});
const available = (plan) => analyze(plan).findings.filter(({ autoFixable }) => autoFixable);

test('deterministic title translations resolve both collisions and change only selected coordinates', () => {
  const before = makeFixPlan();
  const untouched = structuredClone(before);
  const findings = available(before);
  assert.deepEqual(findings.map(({ slideNumber, issueType }) => [slideNumber, issueType]), [[2, 'element-overlap'], [3, 'element-overlap']]);
  const batch = planQualityFixes({ plan: before, theme, findings });
  assert.deepEqual(batch, planQualityFixes({ plan: before, theme, findings }));
  assert.deepEqual(before, untouched);
  assert.equal(available(batch.plan).length, 0);
  for (const { slideNumber, current, proposed } of batch.operations) {
    assert.notEqual(current.y, proposed.y);
    assert.deepEqual(proposed, { ...constrainBox(proposed), align: 'right' });
    assert.deepEqual({ ...current, x: proposed.x, y: proposed.y }, proposed);
    batch.plan.slides[slideNumber - 1].textPlacement = before.slides[slideNumber - 1].textPlacement;
  }
  assert.deepEqual(batch.plan, before); // includes facts, notes, citations, chart and table data
});

test('declines ambiguous custom boxes, clipped or undersized text, invalid geometry and unsupported layouts/rules', () => {
  const plan = makeFixPlan();
  const [finding] = available(plan);
  const slide = plan.slides[1];
  const candidate = (patch, issue = finding) => proposeQualityFix({ finding: issue, slide: { ...slide, ...patch }, plan, theme });
  const title = slide.textPlacement.title;
  assert.equal(candidate({ type: 'chart' }), null);
  assert.equal(candidate({}, { ...finding, issueType: 'small-text' }), null);
  assert.equal(candidate({ textPlacement: { title, subtitle: { ...title } } }), null);
  assert.equal(candidate({ textPlacement: { title: { ...title, x: -0.2 } } }), null);
  assert.equal(candidate({ textPlacement: { title: { ...title, h: .04 } } }), null);
  assert.equal(candidate({ title: 'Revenue and delivery differed by market. '.repeat(7) }), null);
  const body = { ...constrainBox({ x: .06, y: .075, w: .2, h: .06 }), align: 'left' };
  assert.equal(candidate({ textPlacement: { title, bodyContent: body } }), null, 'the proposed anchor would cover the positioned body');
});

test('rejects repeated/conflicting targets and a fix that has already been applied', () => {
  const plan = makeFixPlan();
  const [finding] = available(plan);
  assert.match(planQualityFixes({ plan, theme, findings: [finding, { ...finding, id: 'element-overlap:2:9' }] }).error, /same element/);
  const applied = planQualityFixes({ plan, theme, findings: [finding] });
  assert.match(planQualityFixes({ plan: applied.plan, theme, findings: [finding] }).error, /no longer/);
  const [operation] = applied.operations;
  assert.equal(qualityFixOperationSchema.safeParse(operation).success, true);
  assert.equal(qualityFixOperationSchema.safeParse({ ...operation, proposed: { ...operation.proposed, y: Infinity } }).success, false);
  assert.equal(qualityFixOperationSchema.safeParse({ ...operation, element: 'chartData' }).success, false);
  assert.equal(applyQualityFixesSchema.safeParse({
    planVersion: 2, reportUpdatedAt: new Date(0).toISOString(), findingIds: [finding.id],
    confirmed: true, confirmationToken: 'a'.repeat(64), patch: { plan },
  }).success, false);
});

test('fixed positions reach native PPTX text; chart, editable table, notes and citations remain', async () => {
  const plan = makeFixPlan();
  const [finding] = available(plan);
  const fixed = planQualityFixes({ plan, theme, findings: [finding] });
  const moved = fixed.plan.slides[1];
  const bounds = previewLayout(moved, fixed.plan, theme).find(({ kind }) => kind === 'title');
  const analysis = measurePresentationQuality({ plan: fixed.plan, visualStyle: theme.id });
  assert.ok(!analysis.findings.some(({ issueType, slideNumber }) => issueType === 'element-overlap' && slideNumber === 2));
  const result = await renderPresentation({ presentationPlan: fixed.plan, visualStyle: theme.id });
  const archive = await JSZip.loadAsync(result.buffer, { checkCRC32: true });
  const xml = (path) => archive.file(path).async('string');
  const slide = await xml('ppt/slides/slide2.xml');
  assert.match(slide, new RegExp(`<a:off x="${Math.round(bounds.box.x * 914400)}" y="${Math.round(bounds.box.y * 914400)}"`));
  assert.match(slide, /Quarterly review 2/);
  assert.match(slide, /Source: results\.csv/);
  assert.match(await xml('ppt/notesSlides/notesSlide2.xml'), /Keep this delivery note/);
  assert.match(await xml('ppt/slides/slide5.xml'), /<a:tbl>/);
  assert.match(await xml('ppt/charts/chart1.xml'), /<c:v>120<\/c:v>/);
  assert.ok(Object.keys(archive.files).some((path) => path.startsWith('ppt/embeddings/') && path.endsWith('.xlsx')));
});
