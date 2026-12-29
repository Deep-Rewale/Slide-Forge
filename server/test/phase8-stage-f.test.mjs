import assert from 'node:assert/strict';
import { test } from 'node:test';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { editedPlanSchema } from '../src/validators/planEditingSchemas.js';
import { resolveDesignSlide } from '../src/services/presentation/design/resolveSlide.js';
import { proposeContinuation } from '../src/services/presentation/design/advanced/review.js';
import { renderPresentation } from '../src/services/presentation/pptx/pptxRenderer.js';
import { validateGeneratedPptx } from '../src/services/presentation/pptx/pptxValidation.js';
import { measurePresentationQuality } from '../src/services/presentation/quality/qualityEngine.js';
import { QUALITY_RULES } from '../src/services/presentation/quality/qualityRules.js';
import { makeStageF } from './stage-f-fixture.mjs';

const fixtures = () => Object.fromEntries(Object.entries(makeStageF()).map(([name, plan]) => [name, editedPlanSchema.parse(plan)]));
const resolve = (plan, index) => resolveDesignSlide(plan.slides[index], plan);

test('eleven themes resolve a stable visualization with a chart form, source, native box and exact data', () => {
  const plan = fixtures()['native-chart-atlas'];
  assert.equal(new Set(plan.slides.map(({ design }) => design.theme.id)).size, 11);
  for (const [index, slide] of plan.slides.entries()) {
    const scene = resolve(plan, index);
    assert.deepEqual(scene, resolve(plan, index));
    assert.equal(scene.diagnostics.length, 0, slide.title);
    const chart = scene.elements.find(({ kind }) => kind === 'chart');
    assert.deepEqual(chart.data, slide.chartData);
    assert.deepEqual(chart.sourceReferences, [slide.chartData.source]);
    if (slide.design.visualization) {
      assert.equal(chart.chartType, slide.design.visualization.form);
      assert.equal(scene.visualizationReview.candidates.find(({ form }) => form === chart.chartType).eligible, true);
    }
  }
});

test('unsafe whole, incompatible units, absent time order and unsupported secondary axes preserve a literal ledger', () => {
  const plans = fixtures();
  const finance = plans.finance;
  const unsupported = resolve(finance, 5);
  assert.equal(unsupported.visualizationReview.resolved, 'ledger');
  assert.ok(unsupported.visualizationReview.candidates.find(({ form }) => form === 'secondary-axis').reasons
    .some(({ code }) => code === 'MIXED_UNITS'));
  assert.ok(unsupported.elements.find(({ kind }) => kind === 'table').data.header.includes('Cost (USD)'));
  const atlas = plans['native-chart-atlas'];
  atlas.slides[9].design.visualization.whole.total++;
  atlas.slides[7].design.evidence.order = undefined;
  for (const index of [7, 9]) {
    const scene = resolve(atlas, index);
    assert.equal(scene.visualizationReview.resolved, 'ledger');
    assert.ok(scene.elements.some(({ kind }) => kind === 'table'));
  }
});

test('explicit relationships, ordered time, cohort, reconciled bridges, KPI basis and matrix structure fail safely', () => {
  const plans = fixtures();
  const flow = plans['workflows-and-hierarchy'];
  assert.equal(resolve(flow, 2).elements.filter(({ style }) => style?.geometry === 'connector').length, 4);
  assert.ok(resolve(flow, 2).elements.some(({ id }) => id.endsWith('/edge-gate-pass')));
  flow.slides[2].design.visualization.edges[0].to = 'missing';
  const invalid = resolve(flow, 2);
  assert.ok(invalid.diagnostics.some(({ code }) => code === 'VISUAL_INELIGIBLE'));
  assert.ok(!invalid.elements.some(({ style }) => style?.geometry === 'connector'));
  assert.equal(resolve(flow, 5).visualizationReview.resolved, 'ledger');

  const timeline = plans['timelines-and-infographics'];
  timeline.slides[0].design.visualization.nodes[2].date.value = '2025-01-01';
  assert.equal(resolve(timeline, 0).visualizationReview.resolved, 'ledger');
  const comparisons = plans['funnels-and-matrices'];
  assert.equal(resolve(comparisons, 0).visualizationReview.resolved, 'funnel');
  assert.equal(resolve(comparisons, 1).visualizationReview.resolved, 'labeled-values');
  comparisons.slides[2].design.visualization.quadrants[1].id = 'strength';
  assert.equal(editedPlanSchema.safeParse(comparisons).success, false);

  const finance = plans.finance;
  finance.slides[4].design.visualization.entries.at(-1).value++;
  assert.equal(resolve(finance, 4).visualizationReview.resolved, 'ledger');
  const measures = resolve(plans['kpi-dashboard'], 1).elements.map(({ text }) => text);
  assert.ok(measures.includes('Derived: 75.0% of target'));
  assert.ok(measures.includes('Derived delta: −3 USD'));
  const dashboard = resolve(plans['kpi-dashboard'], 3);
  assert.equal(dashboard.composition, 'dashboard');
  assert.ok(['chart', 'table'].every((kind) => dashboard.elements.some((element) => element.kind === kind)));
  assert.equal(dashboard.elements.filter(({ role }) => role === 'metric').length, 2);
});

test('the existing reviewed table continuation preserves financial values and styling pins', () => {
  const { finance } = fixtures();
  const source = finance.slides.at(-1);
  const proposed = proposeContinuation(finance, finance.slides.length - 1);
  assert.ok(proposed.pages.length > 1, proposed.reason);
  assert.equal(proposed.pages[0].design.slideId, source.design.slideId);
  assert.deepEqual(proposed.pages.flatMap(({ tableData }) => tableData.rows), source.tableData.rows);
  for (const page of proposed.pages) {
    assert.deepEqual(page.tableData.header, source.tableData.header);
    assert.deepEqual(page.design.visualization, source.design.visualization);
    assert.deepEqual(page.sourceReferences, source.sourceReferences);
  }
  assert.equal(editedPlanSchema.safeParse(proposed.plan).success, true);
  assert.equal(Object.keys(QUALITY_RULES).length, 33);
  const result = measurePresentationQuality({ plan: finance });
  assert.ok(result.findings.some(({ evidence }) => evidence?.diagnostic === 'UNSUPPORTED_CHART'));
  assert.ok(result.findings.some(({ evidence }) => evidence?.diagnostic === 'LEDGER_OVERFLOW'));
});

test('native files contain all chart forms with correct Excel values, zeros, nulls and names', async () => {
  const plan = fixtures()['native-chart-atlas'];
  const { buffer } = await renderPresentation({ presentationPlan: plan });
  const validation = await validateGeneratedPptx(buffer, { expectedSlideCount: plan.slides.length });
  assert.equal(validation.ok, true, validation.errors.join('\n'));
  assert.equal(validation.info.charts, 13);
  assert.equal(validation.info.embeddedWorkbooks, 13);
  const zip = await JSZip.loadAsync(buffer);
  const charts = zip.file(/^ppt\/charts\/chart\d+\.xml$/)
    .sort((a, b) => Number(a.name.match(/\d+/)[0]) - Number(b.name.match(/\d+/)[0]));
  for (const [index, file] of charts.entries()) {
    const slide = plan.slides[index];
    const native = await file.async('string');
    if (!slide.design.visualization) continue;
    const form = slide.design.visualization.form;
    const chartNode = ['pie', 'doughnut', 'area', 'line', 'scatter'].includes(form) ? form : 'bar';
    assert.match(native, new RegExp(`<c:${chartNode}Chart>`));
    if (form.startsWith('stacked')) assert.match(native, /<c:grouping val="stacked"/);
    if (form === 'combination') {
      assert.match(native, /<c:lineChart>/);
      assert.match(native, /<c:barChart>/);
    }
    const id = file.name.match(/\d+/)[0];
    const link = await zip.file(`ppt/charts/_rels/chart${id}.xml.rels`).async('string');
    const path = link.match(/\.\.\/(embeddings\/[^"]+\.xlsx)/)[1];
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await zip.file(`ppt/${path}`).async('nodebuffer'));
    const sheet = book.getWorksheet(1);
    const data = slide.chartData;
    if (form === 'scatter') assert.equal(sheet.getCell('A1').value, slide.design.visualization.x.label);
    data.categories.forEach((label, i) => assert.equal(sheet.getCell(i + 2, 1).value, data.xValues?.[i] ?? label));
    data.series.forEach(({ name, values }, col) => {
      assert.equal(sheet.getCell(1, col + 2).value, name);
      values.forEach((value, row) => assert.equal(sheet.getCell(row + 2, col + 2).value, value, `${slide.title}: ${name}/${row}`));
    });
  }
});
