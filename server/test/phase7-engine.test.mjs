import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTypesPlan, numericSourceDocuments } from './phase4-fixtures.mjs';
import { analyzePresentationQuality, qualityAnalysisVersion } from '../src/services/presentation/quality/qualityEngine.js';
import { isQualityReportFresh, sourceRevisionsFor } from '../src/services/presentation/quality/qualityFreshness.js';
import { checkLayoutConsistency } from '../src/services/presentation/quality/qualityLayout.js';
import { QUALITY_CATEGORIES, QUALITY_RULES, QUALITY_SEVERITIES, QUALITY_THRESHOLDS } from '../src/services/presentation/quality/qualityRules.js';
import { presentationQualityReportSchema } from '../src/validators/qualitySchemas.js';

const presentationId = '64a000000000000000000000';
const clock = '2026-11-28T00:00:00.000Z';
const makeSlide = (input = {}) => ({ title: 'Delivery', type: 'text', keyPoints: [], bodyContent: '', sourceReferences: [], ...input });
const analyze = (slides, options = {}) => analyzePresentationQuality({
  presentationId, presentationVersion: 3, plan: { slides }, now: clock, ...options,
});
const types = ({ findings }) => new Set(findings.map(({ issueType }) => issueType));
const wordList = (count) => Array(count).fill('schedule').join(' ');

test('Stage I locks the 33-rule registry and covers legacy invalid geometry and missing images', () => {
  assert.equal(Object.keys(QUALITY_RULES).length, 33);
  for (const [id, [category, severity, title, explanation, recommendation]] of Object.entries(QUALITY_RULES)) {
    assert.match(id, /^[a-z]+(?:-[a-z]+)+$/);
    assert.ok(QUALITY_CATEGORIES.includes(category) && QUALITY_SEVERITIES.includes(severity));
    assert.ok(title && explanation && recommendation);
  }
  const slides = [
    makeSlide({ textPlacement: { title: { x: 0.1, y: 0.1, w: 0, h: 0.15, align: 'left' } } }),
    makeSlide({ type: 'image', title: 'Facility photograph' }),
  ];
  const report = analyze(slides);
  assert.deepEqual(report, analyze(slides));
  for (const [id, slideNumber] of [['invalid-element-bounds', 1], ['missing-image', 2]]) {
    const match = report.findings.find(({ issueType }) => issueType === id);
    assert.equal(match.id, `${id}:${slideNumber}:1`);
    assert.equal(match.severity, QUALITY_RULES[id][1]);
    assert.equal(match.slideNumber, slideNumber);
    assert.equal(match.autoFixable, false);
  }
});
test('visible content, density, structure and duplicate rules report measured evidence', () => {
  const repeated = makeSlide({ bodyContent: 'This is the exact same text.' });
  const deck = [
    makeSlide({ title: ' ', speakerNotes: 'Notes are not visible.' }),
    makeSlide({ keyPoints: Array(9).fill(wordList(25)), bodyContent: wordList(200) }),
    repeated, { ...repeated, bodyContent: ' This is the EXACT same  text. ' },
    makeSlide({ title: 'Next steps', bodyContent: 'Finish milestones.' }),
  ];
  const report = analyze(deck);
  assert.ok(presentationQualityReportSchema.safeParse(report).success);
  assert.deepEqual(report, analyze(deck));
  for (const issue of ['empty-slide', 'missing-title', 'excessive-bullets', 'long-bullet', 'excessive-text', 'repeated-bullets',
    'duplicate-slide', 'missing-opening', 'missing-conclusion', 'repeated-layout']) assert.ok(types(report).has(issue), issue);
  assert.deepEqual(report.findings.find(({ issueType }) => issueType === 'excessive-bullets').evidence,
    { bulletCount: 9, threshold: QUALITY_THRESHOLDS.bullets });
  assert.equal(report.findings.find(({ issueType }) => issueType === 'duplicate-slide').evidence.matchesSlide, 3);
  assert.equal(Object.values(report.summary.severityCounts).reduce((a, b) => a + b), report.summary.total);
  assert.equal(new Set(report.findings.map(({ id }) => id)).size, report.findings.length);
});

test('short decks, a conclusion before appendices, and actual layout differences are not false positives', () => {
  const short = [
    makeSlide({ type: 'title', title: 'Intentional title whitespace', subtitle: 'A short report' }),
    makeSlide({ type: 'section', title: 'Introduction' }),
    makeSlide({ type: 'metric', keyPoints: ['98.5% quality'] }),
  ];
  const long = [...short, makeSlide({ title: 'Proof' }), makeSlide({ title: 'Example' }),
    makeSlide({ type: 'conclusion', title: 'Takeaway' }), makeSlide({ type: 'appendix', title: 'Notes' })];
  for (const deck of [short, long]) {
    const found = types(analyze(deck));
    for (const issue of ['missing-conclusion', 'excessive-empty-space', 'inconsistent-title-size', 'inconsistent-body-size',
      'inconsistent-margins', 'inconsistent-spacing', 'element-overlap', 'inconsistent-footer']) assert.ok(!found.has(issue), issue);
  }
  assert.ok(types(analyze([short[0], ...Array(4).fill(short[1]), long[3]])).has('excessive-sections'));
});

test('raw bounds, resolved overlaps, small type and compressed text placement', () => {
  const slides = [
    makeSlide({ bodyContent: 'A delivery milestone.', textPlacement: { title: { x: 1.1, y: 0.1, w: 0.2, h: 0.2 } } }),
    makeSlide({ title: 'Text for a tiny box with a deliberately constrained width', bodyContent: wordList(40), textPlacement: {
      title: { x: 0.91, y: 0.2, w: 0.16, h: 0.04 }, bodyContent: { x: 0.81, y: 0.2, w: 0.15, h: 0.04 },
    } }),
  ];
  const report = analyze(slides);
  for (const issue of ['element-outside-bounds', 'element-exceeds-bounds', 'element-overlap', 'small-text', 'excessive-empty-space']) {
    assert.ok(types(report).has(issue), issue);
  }
  assert.ok(report.findings.some(({ issueType, evidence }) =>
    issueType === 'element-outside-bounds' && evidence.measurement === 'saved-override'));
});

test('consistency compares comparable roles and detects a shifted measured footer', () => {
  const report = analyze([
    makeSlide({ subtitle: 'The context', bodyContent: 'The short text.' }),
    makeSlide({ title: wordList(18), subtitle: 'Comparison source', bodyContent: wordList(35),
      textPlacement: {
        title: { x: 0.14, y: 0.22, w: 0.2, h: 0.04 }, subtitle: { x: 0.14, y: 0.65, w: 0.4, h: 0.1 },
        bodyContent: { x: 0.12, y: 0.4, w: 0.12, h: 0.04 },
      } }),
  ]);
  for (const issue of ['inconsistent-title-size', 'inconsistent-body-size', 'inconsistent-margins', 'inconsistent-spacing']) {
    assert.ok(types(report).has(issue), issue);
  }
  const findings = [];
  checkLayoutConsistency([{ slide: makeSlide(), slideNumber: 1, elements: [
    { kind: 'footer', value: 'Source: fixture', rect: { x: 0.18, y: 0.8, w: 0.7, h: 0.04 } },
  ] }], (type, number, evidence) => findings.push({ type, number, evidence }));
  assert.equal(findings[0].type, 'inconsistent-footer');
  assert.equal(findings[0].evidence.actualRect[0], 0.18);
});

test('table capacity and type size follow the real render geometry', () => {
  const table = makeSlide({ type: 'table', tableData: {
    header: Array.from({ length: 11 }, (_, index) => index ? `Col ${index + 1}` : ' '),
    rows: Array.from({ length: 20 }, () => Array(11).fill('1')),
  } });
  const report = analyze([makeSlide({ type: 'table' }), table, makeSlide({ type: 'table', tableData: { header: ['Name'], rows: [[' ']] } })]);
  for (const issue of ['empty-table', 'missing-table-headers', 'excessive-table-rows', 'excessive-table-columns', 'small-table-text']) {
    assert.ok(types(report).has(issue), issue);
  }
  assert.equal(report.findings.find(({ issueType }) => issueType === 'small-table-text').evidence.points, 8.5);
  const tighter = analyze([table], { renderLimits: { tableRows: 5, tableColumns: 5 } });
  assert.equal(tighter.findings.find(({ issueType }) => issueType === 'excessive-table-rows').evidence.threshold, 5);
  assert.ok(!types(tighter).has('small-table-text'));
});

test('chart checks cover missing data, empty series, category cap, labels and invalid scatter pairs', () => {
  const categories = Array.from({ length: 13 }, (_, i) => i ? `Category ${i}` : '');
  const report = analyze([
    makeSlide({ type: 'chart' }),
    makeSlide({ type: 'chart', chartData: { categories, series: [{ name: '', values: categories.map(() => null) }] } }),
    makeSlide({ type: 'chart', chartRecommendation: { chartType: 'scatter' },
      chartData: { categories: ['1', '2'], series: [{ name: 'Y', values: [5, 6] }], xValues: [null, 2] } }),
  ]);
  for (const issue of ['missing-chart-data', 'empty-chart-series', 'excessive-chart-categories', 'invalid-chart-data', 'missing-chart-labels']) {
    assert.ok(types(report).has(issue), issue);
  }
  assert.deepEqual(report.findings.find(({ issueType, slideNumber }) => issueType === 'invalid-chart-data' && slideNumber === 3)
    .evidence.usablePoints, [1]);
});

test('freshness is set-based and detects plan, normalized revisions and rule changes', () => {
  const fileId = '64a000000000000000000001';
  const otherFile = '64a000000000000000000002';
  const document = { file: fileId, _id: '64a000000000000000000003', processingRevision: 1, updatedAt: clock };
  const report = analyze([makeSlide()], { sourceFiles: [fileId, otherFile], sourceDocuments: [document] });
  assert.deepEqual(report.sourceRevisions[1], { fileId: otherFile, documentId: null, processingRevision: null, updatedAt: null });
  const identity = { presentationId, presentationVersion: 3, sourceRevisions: [...report.sourceRevisions].reverse() };
  assert.ok(isQualityReportFresh(report, identity));
  assert.ok(!isQualityReportFresh(report, { ...identity, presentationVersion: 4 }));
  assert.ok(!isQualityReportFresh(report, { ...identity, analysisVersion: qualityAnalysisVersion({ tableRows: 5, tableColumns: 5 }) }));
  for (const changed of [{ ...document, processingRevision: 2 }, { ...document, updatedAt: '2026-12-01T00:00:00.000Z' }, null]) {
    const sourceRevisions = sourceRevisionsFor([fileId, otherFile], changed ? [changed] : []);
    assert.ok(!isQualityReportFresh(report, { ...identity, sourceRevisions }));
  }
});

test('60-slide analysis stays bounded without reparsing inputs', (t) => {
  const plan = allTypesPlan();
  const slides = Array.from({ length: 60 }, (_, index) => plan.slides[index % plan.slides.length]);
  const sourceDocuments = numericSourceDocuments();
  const times = [];
  let report;
  for (let pass = 0; pass < 6; pass++) {
    const start = performance.now();
    report = analyze(slides, { sourceDocuments, sourceFiles: sourceDocuments.map(({ file }) => file) });
    if (pass > 0) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  t.diagnostic(`60-slide fixture: median ${times[2].toFixed(1)} ms, max ${times.at(-1).toFixed(1)} ms, ${Buffer.byteLength(JSON.stringify(report))} bytes`);
  assert.equal(report.summary.slideCount, 60);
  assert.ok(times[2] < 1000, '60-slide median exceeded generous CPU regression budget');
});
