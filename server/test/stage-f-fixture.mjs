import { randomUUID } from 'node:crypto';
import { refinementPlan } from './stage-d-refinement-fixture.mjs';
import { pinE, stageEPlan } from './stage-e-fixture.mjs';
import { visualFrame } from '../src/services/presentation/design/visualization/catalog.js';
import { usesStructuredFrame } from '../src/services/presentation/design/visualization/schema.js';

const step = (id, label, extra = {}) => ({ id, label, ...extra });
const edge = (from, to, label) => ({ id: `${from}-${to}`, from, to, ...(label && { label }) });
const metric = (id, label, value, unit, basis = 'actual', extra = {}) =>
  ({ id, label, value, unit, basis, period: 'Quarter 4', ...extra });

export function makeStageF(options = {}) {
  const base = new Map();
  function slide(theme, type, title, layout, visual, content = {}) {
    if (!base.has(theme)) base.set(theme, refinementPlan(theme, options));
    const prior = base.get(theme).slides.find((item) => item.type === type);
    const { asset: _asset, metric: _metric, evidence: _evidence, ...design } = prior.design;
    const source = { fileId: options.fileId ?? '700000000000000000000001',
      fileName: 'visualization-fixtures.csv', grid: 'Visualization fixtures', kind: 'table' };
    const { chartData = undefined, tableData = undefined, evidence, ...copy } = content;
    const entry = pinE({ ...prior, title, subtitle: '', bodyContent: '', keyPoints: [], chartRecommendation: null,
      chartData: chartData && { ...chartData, source }, tableData: tableData && { ...tableData, source },
      sourceReferences: base.get(theme).slides[7].sourceReferences, ...copy,
      speakerNotes: 'Synthetic Stage F operations and finance examples for native PowerPoint review.',
      design: { ...design, slideId: randomUUID(), visualization: { version: 1, ...visual }, ...(evidence && { evidence }) },
    }, layout);
    if (usesStructuredFrame(entry.design.visualization)) entry.design.layout = visualFrame(entry.design.theme);
    return entry;
  }
  const chart = (theme, form, title, series, {
    categories = ['Q1', 'Q2', 'Q3', 'Q4'], xValues, time = false, unit = 'count', visual = {}, layout = 'plot',
  } = {}) => slide(theme, 'chart', title, layout, { kind: 'chart', form, ...visual }, {
    evidence: { period: 'Fiscal year', ...(time && { order: 'time' }), units: series.map(({ name, unit: override }) =>
      ({ series: name, unit: override ?? unit })) },
    chartData: { title, categories, ...(xValues && { xValues }), series: series.map(({ name, values }) => ({ name, values })) },
  });
  const item = (name, values, unit) => ({ name, values, unit });
  const volume = item('Visits', [12, 18, 24, 34]);
  const pilot = chart('boardroom', 'column', 'Visits recorded', [volume]);
  const comparison = { ...pilot, design: { ...pilot.design, slideId: randomUUID(), visualization: undefined } };
  const native = [
    comparison, pilot,
    chart('swiss-grid', 'bar', 'Regional visits', [item('Visits', [28, 15, 23, 12])], {
      categories: ['North', 'East', 'South', 'West'], visual: { highlight: 0, dataLabels: true } }),
    chart('data-intelligence', 'grouped-column', 'Volume vs plan', [volume, item('Plan', [15, 21, 25, 30])]),
    chart('boardroom', 'grouped-bar', 'Regional capacity', [item('Available', [17, 22, 26, 31]), item('Required', [19, 25, 25, 29])]),
    chart('studio-pop', 'stacked-bar', 'Channels by quarter', [item('Digital', [5, 9, 16, 19]), item('On site', [7, 9, 8, 15])],
      { visual: { sharedScope: 'Disjoint intake channels' } }),
    chart('obsidian-systems', 'stacked-column', 'Capacity movements', [item('Ingress', [12, 18, 25, 28]), item('Offline', [-3, -6, -5, -4])],
      { visual: { sharedScope: 'Disjoint capacity contributions' } }),
    chart('venture', 'line', 'Net additions', [item('Sites', [-2.25, 0, null, 3.875])], { time: true }),
    chart('dispatch', 'area', 'Field visits', [volume], { time: true }),
    chart('atelier', 'pie', 'Material mix', [item('Pieces', [10, 13, 17])], {
      categories: ['Clay', 'Stone', 'Glass'], visual: { whole: { label: 'All pieces', total: 40 }, dataLabels: true } }),
    chart('campaign-signal', 'doughnut', 'Intake by channel', [item('Requests', [28, 30, 42])], {
      categories: ['Email', 'Direct', 'Site'], visual: { whole: { label: 'All intake', total: 100 } } }),
    chart('research-folio', 'scatter', 'Bench observations', [item('Drift', [3.125, 0, -1.75, 2.5])], {
      categories: ['A', 'B', 'C', 'D'], xValues: [0, 1.25, 3.5, 4], unit: 'hours', visual: { x: { label: 'Run time', unit: 'hours' } } }),
    chart('cinematic', 'combination', 'Shifts planned and filled', [item('Planned', [14, 21, 29, 41]), item('Filled', [10, 19, 26, 37])],
      { time: true }),
  ];
  const finance = [
    chart('boardroom', 'column', 'Revenue by quarter', [item('Revenue', [621.25, 708.5, 782.75, 819.25])], { unit: 'USD', time: true }),
    chart('data-intelligence', 'grouped-column', 'Expense budget and actual', [item('Budget', [150, 165, 177, 182]), item('Actual', [151, 159.5, 178.25, 179])],
      { unit: 'USD', visual: { seriesBasis: [{ series: 'Budget', basis: 'budget' }, { series: 'Actual', basis: 'actual' }] } }),
    chart('data-intelligence', 'combination', 'Volume outlook', [item('Actual', [12, 18, 24, null]), item('Forecast', [null, 21, 27, 31])],
      { time: true, visual: { seriesBasis: [{ series: 'Actual', basis: 'actual' }, { series: 'Forecast', basis: 'forecast' }] } }),
    slide('boardroom', 'table', 'Profit and loss', 'ledger', { kind: 'table', rows: [
      { label: 'Gross profit', role: 'subtotal' }, { label: 'Operating income', role: 'total' },
    ], groupedColumns: [{ label: 'USD · posted results', first: 1, last: 2 }] }, { tableData: {
      header: ['Accounts', 'Q3', 'Q4'], rows: [['Revenue', '782.75', '819.25'], ['Cost of sales', '−241', '−249.50'],
        ['Gross profit', '541.75', '569.75'], ['Operating costs', '−178.25', '−179'], ['Operating income', '363.50', '390.75']],
    } }),
    slide('data-intelligence', 'chart', 'Opening to closing cash', 'ledger', { kind: 'bridge', period: 'Quarter 4', unit: 'USD', entries: [
      { id: 'open', label: 'Opening', role: 'opening', value: 120 },
      { id: 'receipts', label: 'Receipts', role: 'change', value: 23.75 },
      { id: 'payroll', label: 'Payroll', role: 'change', value: -18.5 },
      { id: 'close', label: 'Closing', role: 'closing', value: 125.25 },
    ] }),
    chart('data-intelligence', 'secondary-axis', 'Like periods, unlike units', [item('Visits', [12, 18, 24, 34]), item('Cost', [72.5, 93, 106.25, 145], 'USD')]),
    slide('boardroom', 'table', 'Reconciliation register', 'ledger', { kind: 'table', rows: [{ label: 'R16', role: 'total' }] }, { tableData: {
      header: ['Reference', 'Balance (USD)', 'Status'], rows: Array.from({ length: 16 }, (_, index) =>
        [`R${index + 1}`, `${index % 2 ? '-' : ''}${index}.25`, index % 3 ? 'Verified' : 'Pending']),
    } }),
  ];
  const process = (theme, family, title, nodes, edges = [], extra = {}) =>
    slide(theme, ['timeline', 'roadmap'].includes(family) ? 'timeline' : 'process', title, 'reading',
      { kind: 'diagram', family, nodes, edges, ...extra });
  const intake = [step('intake', 'Receive request', { role: 'input' }), step('check', 'Validate record', { role: 'decision' }),
    step('release', 'Notify desk', { role: 'output' })];
  const flow = [
    process('swiss-grid', 'horizontal', 'Input to service', intake, [edge('intake', 'check'), edge('check', 'release')]),
    process('dispatch', 'vertical', 'Review field notes', [step('read', 'Read the notes'), step('record', 'Record gaps'), step('confirm', 'Confirm with team')]),
    process('obsidian-systems', 'workflow', 'Signal handling', [
      step('gate', 'Validate', { role: 'decision' }), step('pass', 'Queue'),
      step('fail', 'Review'), step('publish', 'Publish'), step('fix', 'Correct'),
    ], [edge('gate', 'pass', 'Valid'), edge('gate', 'fail', 'Incomplete'), edge('pass', 'publish'), edge('fail', 'fix')]),
    process('studio-pop', 'cycle', 'Print proof cycle', ['Draft', 'Proof', 'Review', 'Revise'].map((label, i) => step(`n${i}`, label)),
      [edge('n0', 'n1'), edge('n1', 'n2'), edge('n2', 'n3'), edge('n3', 'n0')]),
    process('obsidian-systems', 'hierarchy', 'Operations reporting', [step('lead', 'Operations lead'), step('field', 'Field supervisor'),
      step('desk', 'Desk supervisor'), step('wk1', 'Field team'), step('wk2', 'Intake team')],
    [edge('lead', 'field'), edge('lead', 'desk'), edge('field', 'wk1'), edge('desk', 'wk2')]),
    process('boardroom', 'hierarchy', 'Coverage directory', [step('field', 'Field team'), step('desk', 'Service desk')]),
  ];
  const date = (value, basis) => ({ date: { value, basis } });
  const timeline = [
    process('swiss-grid', 'timeline', 'Field milestones', [
      step('start', 'Pilot starts', date('2026-01-15', 'actual')), step('check', 'Access review', date('2026-03-23', 'planned')),
      step('release', 'Close report', date('2026-06-30', 'estimated')),
    ]),
    process('research-folio', 'timeline', 'Sampling chronology', [
      step('visit', 'Initial visit', date('2026-01-15', 'actual')), step('revisit', 'Return to site', date('2026-02-02', 'actual')),
      step('report', 'Review record', date('2026-04-01', 'planned')),
    ], [], { orientation: 'vertical' }),
    process('campaign-signal', 'roadmap', 'Launch by workstream', [
      step('draft', 'Draft artwork', { lane: 'creative' }), step('proof', 'Proof artwork', { lane: 'creative' }),
      step('pilot', 'Run test', { lane: 'channels' }), step('report', 'Report result', { lane: 'channels' }),
    ], [], { lanes: [{ id: 'creative', label: 'Creative' }, { id: 'channels', label: 'Channels' }] }),
    process('research-folio', 'facts', 'Evidence and limits', [
      step('cohort', 'One field cohort', { detail: 'Same transect on each visit.' }),
      step('scope', 'One reporting window', { detail: 'Visits outside the period were excluded.' }),
      step('limit', 'Illustrative results', { detail: 'No causal effect is estimated.' }),
    ]),
  ];
  const kpi = [
    slide('cinematic', 'metric', 'Bench exposure', 'measure', { kind: 'kpi', metrics: [metric('hours', 'Run time', 42.125, 'hours')] }),
    slide('data-intelligence', 'metric', 'Quarterly measures', 'strip', { kind: 'kpi', metrics: [
      metric('visits', 'Service visits', 234, 'count'),
      metric('progress', 'Visits completed', 75, 'count', 'actual',
        { baseline: { label: 'Target', value: 100, unit: 'count', basis: 'target' }, progress: 'actual-over-target' }),
      metric('spend', 'Operating costs', 179, 'USD', 'actual',
        { baseline: { label: 'Budget', value: 182, unit: 'USD', basis: 'budget' }, calculation: 'actual-minus-baseline' }),
    ] }),
    slide('venture', 'metric', 'Opening a second region', 'measure', { kind: 'kpi', metrics: [metric('sites', 'Active sites', 12, 'count'),
      metric('next', 'Planned sites', 17, 'count', 'forecast', { detail: 'Scenario subject to staffing.' })] }),
  ];
  const dashboard = chart('data-intelligence', 'column', 'Intake monitoring', [volume], { layout: 'dashboard' });
  dashboard.design.material = { metrics: [
    { id: randomUUID(), value: 12, unit: 'count', label: 'Opening visits', period: 'Q1', basis: 'actual' },
    { id: randomUUID(), value: 34, unit: 'count', label: 'Latest visits', period: 'Q4', basis: 'actual' },
  ], consistency: 'finance' };
  dashboard.tableData = { source: dashboard.chartData.source,
    header: ['Period', 'Visits'], rows: [['Q3', '24'], ['Q4', '34']] };
  kpi.push(dashboard);
  const stages = [step('reach', 'Cohort entrants', { count: 180 }), step('trial', 'Started trial', { count: 92 }),
    step('use', 'Completed onboarding', { count: 38 }), step('retain', 'Retained', { count: 25 })];
  const comparisons = [
    slide('campaign-signal', 'chart', 'From entry to retention', 'reading', { kind: 'funnel', cohort: 'Q4 signup cohort', period: 'Quarter 4', nested: true, stages }),
    slide('campaign-signal', 'chart', 'Independent campaign counts', 'reading', { kind: 'funnel', cohort: 'Separate campaign cohorts',
      period: 'Quarter 4', nested: false, stages }),
    slide('studio-pop', 'comparison', 'Edition planning', 'reading', { kind: 'matrix', family: 'swot',
      quadrants: [{ id: 'strength', text: 'Repeatable core print.' }, { id: 'weakness', text: 'One finishing station.' },
        { id: 'opportunity', text: 'Two regional stockists.' }, { id: 'threat', text: 'Long supplier lead time.' }] }),
    slide('atelier', 'comparison', 'Specimen notes', 'matrix', { kind: 'matrix', family: 'feature' }, { tableData: {
      header: ['Attribute', 'Terra', 'Forma'], rows: [['Finish', 'Matte', 'Gloss'], ['Height (cm)', '22.5', '18'], ['Batch', 'A01', 'C02']],
    } }),
    slide('boardroom', 'comparison', 'Operating-risk grid', 'matrix', { kind: 'matrix', family: 'risk',
      axes: ['Impact', 'Likelihood'] }, { tableData: {
      header: ['Impact / likelihood', 'Low', 'High'], rows: [['Low', 'Schedule change', 'Late intake'], ['High', 'Depot closure', 'Staffing gap']],
    } }),
  ];
  return Object.fromEntries(Object.entries({
    'native-chart-atlas': native, finance, 'kpi-dashboard': kpi, 'workflows-and-hierarchy': flow,
    'timelines-and-infographics': timeline, 'funnels-and-matrices': comparisons,
  }).map(([name, slides]) => [name, stageEPlan(slides, `Stage F — ${name.replaceAll('-', ' ')}`)]));
}

export function stageFSource() {
  const header = ['Deck', 'Slide', 'Series or row', 'Category or field', 'Value', 'X value'];
  const rows = Object.entries(makeStageF()).flatMap(([deck, plan]) => plan.slides.flatMap((slide) => {
    const prefix = [deck, slide.title];
    const chart = slide.chartData;
    if (chart) return chart.series.flatMap(({ name, values }) => chart.categories.map((category, index) =>
      [...prefix, name, category, String(values[index] ?? ''), String(chart.xValues?.[index] ?? '')]));
    if (slide.tableData) return slide.tableData.rows.flatMap((row) => row.slice(1).map((value, i) =>
      [...prefix, row[0], slide.tableData.header[i + 1], value, '']));
    const visual = slide.design.visualization;
    return [
      ...(visual.metrics ?? visual.entries ?? []).map(({ label, value }) => [...prefix, '', label, String(value), '']),
      ...(visual.stages ?? []).map(({ label, count }) => [...prefix, '', label, String(count), '']),
      ...(visual.nodes ?? []).map(({ label, date, detail }) => [...prefix, '', label, date?.value ?? detail ?? '', '']),
    ];
  }));
  return { name: 'visualization-fixtures.csv', grid: 'Visualization fixtures', header, rows,
    csv: [header, ...rows].map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n') };
}
