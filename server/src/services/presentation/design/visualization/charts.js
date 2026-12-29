import { advance, inkPt, typeFor } from '../designFit.js';
import { contrast } from '../designRegistry.js';
import { chartForms } from './schema.js';
import { literalLedger } from '../premium/evidence.js';

const allowed = new Set(chartForms.filter((form) => form !== 'secondary-axis'));
export const polar = (form) => form === 'pie' || form === 'doughnut';
export const horizontalChart = (form) => form.endsWith('bar');
export const stacked = (form) => form.startsWith('stacked');
const temporal = new Set(['line', 'area', 'combination']);

export function scaleFor(values, zero = true) {
  let min = Math.min(...values), max = Math.max(...values);
  if (zero) { min = Math.min(min, 0); max = Math.max(max, 0); }
  if (min === max) max = min + (Math.abs(min) * .2 || 1);
  const span = (max - min) / 4;
  const base = 10 ** Math.floor(Math.log10(span));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * base >= span) * base;
  const fixed = (number) => Number(number.toPrecision(13));
  return { min: fixed(Math.floor(min / step) * step), max: fixed(Math.ceil(max / step) * step), step: fixed(step) };
}

export const axisTicks = ({ min, max, step }) =>
  Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => Number((min + i * step).toPrecision(13)));

export function chartLedger(slide) {
  const table = literalLedger(slide.chartData, slide.design.evidence);
  const visual = slide.design.visualization;
  if (!table || !visual || visual.kind !== 'chart') return table;
  const { series } = slide.chartData;
  if (slide.chartData.xValues && visual.x) table.header[1] = `${visual.x.label} (${visual.x.unit})`;
  const offset = table.header.length - series.length;
  for (const [index, { name }] of series.entries()) {
    const status = visual.seriesBasis?.find(({ series }) => series === name)?.basis;
    if (status) table.header[offset + index] += ` · ${status}`;
  }
  return table;
}

/** Pure eligibility, exposed for Stage H and the layout comparison. */
export function evaluateCharts(theme, box, slide) {
  const visual = slide.design.visualization;
  const data = slide.chartData;
  const evidence = slide.design.evidence;
  const categories = data?.categories ?? [];
  const series = data?.series ?? [];
  const xs = data?.xValues;
  const names = series.map(({ name }) => name);
  const numeric = series.flatMap(({ values }) => values.filter(Number.isFinite));
  const units = new Map(evidence?.units.map(({ series, unit }) => [series, unit]));
  const unit = units.get(names[0]);
  const basis = new Map(visual.seriesBasis?.map(({ series, basis }) => [series, basis]));
  const points = theme.typography.scale[4];
  const typography = typeFor(theme, 'body', [...categories, ...names].join(' '));
  const width = (text) => advance(text, typography) * points;
  const palette = [...new Set([...theme.chart.series, theme.color.ink])];
  const labels = names.map((name) => basis.has(name) ? `${name} · ${basis.get(name)}` : name);
  const decisions = chartForms.map((form) => {
    const reasons = [];
    const reject = (condition, code, message) => { if (condition) reasons.push({ code, message }); };
    const isPolar = polar(form);
    const isStack = stacked(form);
    const isHorizontal = horizontalChart(form);
    const isScatter = form === 'scatter';
    reject(!allowed.has(form), 'UNSUPPORTED_CHART', 'Secondary axes are not enabled; independent units remain in the ledger.');
    reject(!data || categories.length < 2 || !series.length, 'MISSING_EVIDENCE', 'A saved numeric series and named categories are required.');
    reject(names.some((name) => !name.trim()) || new Set(names).size !== names.length || categories.some((name) => !name.trim())
      || new Set(categories).size !== categories.length, 'MISSING_LABELS', 'Series and category labels must be nonempty and unique.');
    reject(names.length !== units.size || !unit || names.some((name) => !units.has(name)),
      'UNSPECIFIED_UNITS', 'Each series needs a matching explicit unit.');
    reject(new Set(units.values()).size > 1, 'MIXED_UNITS', 'Unlike values cannot share the same scale.');
    reject(basis.size && (basis.size !== names.length || names.some((name) => !basis.has(name))
      || visual.seriesBasis.length !== basis.size), 'MISSING_LABELS', 'Supply exactly one basis for each series when comparing actuals, forecasts or targets.');
    reject(temporal.has(form) && evidence?.order !== 'time', 'VISUAL_INELIGIBLE', 'Line, area and combination charts require an explicit time order.');
    reject(Boolean(xs) !== isScatter || isScatter && (!visual.x || xs.some((number) => !Number.isFinite(number))),
      'VISUAL_INELIGIBLE', 'Scatter requires complete paired X values and an explicit numeric X label/unit; other charts use named categories.');
    reject(isScatter && (series.length !== 1 || new Set(xs).size < 2),
      'VISUAL_INELIGIBLE', 'The scatter treatment takes one Y series with at least two different X coordinates.');
    reject(form === 'combination' && series.length !== 2, 'VISUAL_INELIGIBLE', 'The same-axis combination takes two named series: columns first, line second.');
    reject(form.startsWith('grouped') && series.length < 2, 'VISUAL_INELIGIBLE', 'Grouping requires at least two comparable series.');
    reject(isStack && (series.length < 2 || !visual.sharedScope || basis.size && new Set(basis.values()).size > 1),
      'VISUAL_INELIGIBLE', 'Stack additive series only when they share a stated scope and basis.');
    reject(form === 'area' && (series.length !== 1 || numeric.some((number) => number < 0)),
      'VISUAL_INELIGIBLE', 'The area treatment requires one nonnegative magnitude series.');
    const total = numeric.reduce((sum, number) => sum + number, 0);
    reject(isPolar && (series.length !== 1 || categories.length > 5 || numeric.length !== categories.length
      || numeric.some((number) => number <= 0) || !visual.whole
      || Math.abs(total - visual.whole.total) > Math.max(1, Math.abs(total)) * 1e-12),
    'VISUAL_INELIGIBLE', 'The positive parts must account for one explicit, reconciled whole.');
    reject(series.some(({ values }) => values.length !== categories.length || !values.some(Number.isFinite))
      || temporal.has(form) && series.some(({ values }) => values.filter(Number.isFinite).length < 2),
    'MISSING_EVIDENCE', 'Every series needs saved observations; a trend needs two.');
    reject((isStack || form === 'area' || isScatter) && numeric.length !== series.length * categories.length,
      'VISUAL_INELIGIBLE', 'Incomplete stacks, filled areas or scatter coordinates use a ledger.');
    reject(numeric.concat(xs ?? []).some((number) => Math.abs(number) > 1e9 || (number && Math.abs(number) < 1e-6)),
      'PLOT_DENSITY', 'Value magnitude is outside the readable axis range.');
    const plotWidth = box.w * inkPt;
    const plotHeight = box.h * inkPt;
    const legend = isPolar || series.length > 1;
    const categoryWidth = Math.max(0, ...categories.map(width));
    const legendWidth = plotWidth / (isPolar ? categories.length : series.length);
    reject(series.length > Math.min(3, palette.length) || categories.length > 10 || box.w < 3.55 || box.h < 1.55,
      'PLOT_DENSITY', 'The chart exceeds this theme or frame’s readable series/category capacity.');
    reject(!isPolar && !isScatter && (isHorizontal ? categoryWidth + 18 > plotWidth * .31
      || plotHeight / categories.length < points * 1.6 : categoryWidth + 10 > plotWidth * .74 / categories.length)
      || legend && (isPolar ? categories : labels).some((label) => width(label) + 17 > legendWidth),
    'PLOT_DENSITY', 'The axis labels or legend cannot fit at the evidence type floor.');
    reject(visual.dataLabels && (!['bar', 'column', 'pie', 'doughnut'].includes(form) || series.length !== 1 || categories.length > 6
      || box.h < 2.25 || Math.max(0, ...numeric.map((number) => width(String(number)))) > plotWidth * .65 / categories.length),
    'PLOT_DENSITY', 'Direct data labels need a small, spacious single series.');
    reject(visual.highlight !== undefined && (!['bar', 'column'].includes(form) || series.length !== 1 || visual.highlight >= categories.length),
      'VISUAL_INELIGIBLE', 'A highlighted category requires a valid index and a single bar or column series.');
    return { form, eligible: !reasons.length, reasons };
  });
  return { requested: visual.form, candidates: decisions, fallback: 'ledger', unit, typography, points, labels, palette };
}

export function resolveChart(theme, slot, slide) {
  const visual = slide.design.visualization;
  const report = evaluateCharts(theme, slot.box, slide);
  const selected = report.candidates.find(({ form }) => form === visual.form);
  if (!selected.eligible) return { ...selected.reasons[0], report };
  const data = slide.chartData;
  const { unit, typography, points, labels, palette } = report;
  const form = visual.form;
  const values = stacked(form) ? data.categories.flatMap((_, i) => {
    const values = data.series.map(({ values }) => values[i]);
    return [values.reduce((sum, n) => sum + Math.min(0, n), 0), values.reduce((sum, n) => sum + Math.max(0, n), 0)];
  }) : data.series.flatMap(({ values }) => values.filter(Number.isFinite));
  const scale = scaleFor(values);
  const xScale = data.xValues && scaleFor(data.xValues, false);
  const width = slot.box.w * inkPt;
  const height = slot.box.h * inkPt;
  const isPolar = polar(form);
  const leftCopy = horizontalChart(form) ? data.categories : axisTicks(scale).map(String);
  const left = isPolar ? .16 : Math.max(.12, (Math.max(...leftCopy.map((label) => advance(label, typography) * points)) + 16) / width);
  const legend = isPolar || data.series.length > 1 || labels[0] !== data.series[0].name;
  const bottom = (legend ? 53 : 24) / height;
  const plot = { x: left, y: .075, w: (isPolar ? .84 : .95) - left, h: .925 - bottom };
  if (plot.h < .4 || plot.w < .55 || (scale.max - scale.min) / scale.step * (points + 4) > height * plot.h) {
    const reason = { code: 'PLOT_DENSITY', message: 'The axis and label bands leave too little readable plot area.' };
    return { ...reason, report: { ...report, candidates: report.candidates.map((candidate) =>
      candidate === selected ? { ...candidate, eligible: false, reasons: [reason] } : candidate) } };
  }
  const details = [
    data.title || labels.join(' / '), unit, slide.design.evidence.period,
    visual.sharedScope, visual.whole && `${visual.whole.label}: ${visual.whole.total} ${unit}`,
    visual.x && `${visual.x.label} (${visual.x.unit})`, visual.highlight !== undefined && `Focus: ${data.categories[visual.highlight]}`,
  ].filter(Boolean);
  const extras = [visual.annotation, ...labels.filter((label, i) => label !== data.series[i].name),
    form === 'combination' && `Columns: ${labels[0]}; line: ${labels[1]}.`,
    form === 'scatter' && `Observations: ${data.categories.join(', ')}.`].filter(Boolean);
  const chartColors = isPolar
    ? [...new Set([...palette, theme.color.secondary, theme.color.accent,
      '707070', '856440', '4B6878', 'A83A4D', 'F0BC76', '8DDBCF', 'B4BDF4', 'F1A9D1', 'D1DB87'])]
      .filter((color) => contrast(color, theme.color.field) >= 3).slice(0, data.categories.length)
    : palette;
  const lightLabels = isPolar && chartColors.every((color) => contrast('FFFFFF', color) >= 4.5);
  const darkLabels = isPolar && chartColors.every((color) => contrast('101010', color) >= 4.5);
  return {
    data, unit, typography, points, chartType: form, scale, xScale, plot, label: details.join(' · '), report,
    visual: { version: 1, legend, labels, annotation: extras.join(' '), xLabel: visual.x?.label,
      showValues: Boolean(visual.dataLabels && (!isPolar || lightLabels || darkLabels)),
      labelInk: isPolar ? lightLabels ? 'FFFFFF' : '101010' : theme.color.ink,
      highlight: visual.highlight, note: details.join(' · '),
      rail: visual.annotation || (isPolar ? data.categories.map((category, index) =>
        `${category}: ${data.series[0].values[index]} ${unit}`).join('\n') : undefined) },
    style: { fill: theme.color.field, grid: theme.chart.grid, ink: theme.color.ink,
      series: chartColors, accent: theme.color.accent, gap: theme.grid.columns >= 10 ? 70 : 88,
      line: theme.id === 'obsidian-systems' ? 2.4 : 1.85 },
  };
}
