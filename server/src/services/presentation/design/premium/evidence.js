import { advance, fitText, inkPt, isNumber, typeFor } from '../designFit.js';
import { effectiveChartType } from '../../planEditing.js';

function plotScale(series) {
  const values = series.flatMap((entry) => entry.values).filter(Number.isFinite);
  const lower = Math.min(0, ...values);
  const upper = Math.max(0, ...values);
  const target = (upper - lower || 1) / 4;
  const scale = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find((multiple) => multiple * scale >= target) * scale;
  const clean = (value) => Number(value.toPrecision(12));
  return { min: clean(Math.floor(lower / step) * step), max: clean(Math.ceil((upper || (lower === 0 ? 1 : 0)) / step) * step), step: clean(step) };
}

export function plotEvidence(theme, slot, slide) {
  const data = slide.chartData;
  if (!data?.categories?.length) return { code: 'MISSING_EVIDENCE', message: 'No saved chart data. A ledger is shown only if values are available.' };
  const { evidence } = slide.design;
  const units = new Map(evidence?.units.map(({ series, unit }) => [series, unit]));
  const names = data.series.map(({ name }) => name);
  const unit = units.get(names[0]);
  if (!unit || names.length !== units.size || new Set(names).size !== names.length || names.some((name) => !units.has(name))) {
    return { code: 'UNSPECIFIED_UNITS', message: 'Chart series require explicit matching units. Plot withheld.' };
  }
  if (new Set(units.values()).size > 1) return { code: 'MIXED_UNITS', message: 'Unlike units are kept separate in a ledger.' };
  const preferredLine = ['venture', 'obsidian-systems'].includes(theme.id) && evidence.order === 'time';
  const chartType = !slide.chartRecommendation && preferredLine ? 'line' : effectiveChartType(slide);
  if (!['column', 'line'].includes(chartType) || data.xValues) {
    return { code: 'UNSUPPORTED_CHART', message: 'This chart form is not enabled in the premium path. See the source values.' };
  }
  const points = theme.typography.scale[4];
  const typography = typeFor(theme, 'body', [...names, ...data.categories].join(' '));
  const available = slot.box.w * inkPt * 0.85;
  if (names.length > Math.min(2, theme.chart.series.length) || data.categories.length > 8
    || names.some((name) => advance(name, typography) * points + 18 > available / names.length)
    || data.categories.some((category) => !category.trim() || advance(category, typography) * points + 4 > available / data.categories.length)
    || data.series.some(({ values }) => values.filter(Number.isFinite).length < 2
      || values.some((value) => value !== null && (Math.abs(value) > 100_000 || (value !== 0 && Math.abs(value) < .001))))) {
    return { code: 'PLOT_DENSITY', message: 'Plot labels or values exceed the readable chart budget.' };
  }
  return {
    data, unit, chartType, points, typography, scale: plotScale(data.series),
    label: `${data.title || names.join(' / ')} · ${unit} · ${evidence.period}`,
    plot: { x: .13, y: .07, w: .83, h: data.series.length > 1 ? .69 : .78 },
    style: { fill: theme.color.field, grid: theme.chart.grid, ink: theme.color.ink, series: theme.chart.series.slice(0, data.series.length) },
  };
}

export function literalLedger(chart, evidence) {
  if (!chart) return null;
  const units = new Map(evidence?.units.map(({ series, unit }) => [series, unit]));
  return {
    source: chart.source,
    header: ['Category', ...(chart.xValues ? ['X value'] : []),
      ...chart.series.map(({ name }) => `${name} (${units.get(name) ?? 'unlabeled'})`)],
    rows: chart.categories.map((category, index) => [category, ...(chart.xValues ? [String(chart.xValues[index] ?? '—')] : []),
      ...chart.series.map(({ values }) => String(values[index] ?? '—'))]),
  };
}

export function tableEvidence(theme, slot, data, capacity, { maxRowHeight = .41 } = {}) {
  if (!data?.header.length || !data.rows.length) return null;
  const { box } = slot;
  const points = theme.typography.scale[4];
  const typography = typeFor(theme, 'evidence', [...data.header, ...data.rows.flat()].join(' '));
  const columnWidth = box.w / data.header.length;
  const headerHeight = 0.46;
  const rowHeight = Math.min(maxRowHeight, (box.h - headerHeight) / data.rows.length);
  if (data.rows.length > capacity.rows || data.header.length > capacity.columns) return null;
  const rows = [data.header, ...data.rows].map((row, index) => row.map((text) => {
    const align = index > 0 && isNumber(text) ? 'right' : 'left';
    const cell = { w: columnWidth - .13, h: (index === 0 ? headerHeight : rowHeight) - .055 };
    return { text, align, lines: fitText(text, cell, typography, points, points, theme.typography.lineSpacing) };
  }));
  if (rows.some((row) => row.some(({ lines }) => lines.status === 'overflow'))) return null;
  return {
    box: { ...box, h: headerHeight + rowHeight * data.rows.length }, data, rows, typography, columnWidth, points,
    rowHeights: [headerHeight, ...data.rows.map(() => rowHeight)],
    style: { fill: theme.color.field, stripe: theme.table.stripe, border: theme.table.border, ink: theme.color.ink },
  };
}
