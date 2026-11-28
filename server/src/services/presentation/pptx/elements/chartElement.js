/**
 * Chart elements — real, editable PowerPoint charts.
 *
 * Charts are added through PptxGenJS' `addChart`, which writes a genuine
 * OOXML chart part (`ppt/charts/chartN.xml`) plus an embedded workbook
 * (`ppt/embeddings/*.xlsx`). That means the data is editable: clicking the
 * chart in PowerPoint or Google Slides opens the underlying numbers.
 *
 * Chart types supported here: bar, column (vertical bar), horizontalBar,
 * line, pie, doughnut, area, scatter. The plan vocabulary (bar, line, pie,
 * area, scatter) maps onto these; `doughnut` and `column` are available to
 * the renderer as well.
 *
 * Data always arrives pre-derived from the plan/source documents — this
 * module never invents a value.
 */
import { chartPalette } from '../pptxTheme.js';
import { normalizeText, truncate } from '../pptxHelpers.js';

/** Plan/element chart type → PptxGenJS chart part name. */
const PPTX_TYPE = {
  bar: 'bar', // horizontal bars
  column: 'bar', // vertical columns (same part, different barDir)
  horizontalBar: 'bar',
  line: 'line',
  pie: 'pie',
  doughnut: 'doughnut',
  area: 'area',
  scatter: 'scatter',
};

export const SUPPORTED_CHART_TYPES = Object.freeze(Object.keys(PPTX_TYPE));

/** Does this chart type draw axes? (Pie/doughnut never do.) */
function hasAxes(type) {
  return type !== 'pie' && type !== 'doughnut';
}

/**
 * Place a chart inside `box`.
 *
 * @param {object} slide PptxGenJS slide
 * @param {{ chartType: string, categories: string[], series: {name: string,
 *           values: number[]}[], box: object, theme: object,
 *           title?: string, showLegend?: boolean, showValues?: boolean }} spec
 * @returns {{ placed: boolean, pptxType: string|null, barDir: string|null }}
 */
export function addChartElement(slide, spec) {
  const {
    chartType = 'column',
    categories = [],
    series = [],
    xValues,
    box,
    theme,
    title = '',
    showLegend = null,
    showValues = false,
  } = spec;

  const pptxType = Object.hasOwn(PPTX_TYPE, chartType) ? PPTX_TYPE[chartType] : null;
  if (!pptxType) return { placed: false, pptxType: null, barDir: null };
  if (categories.length === 0 || series.length === 0) {
    return { placed: false, pptxType: null, barDir: null };
  }

  const roundTypes = pptxType === 'pie' || pptxType === 'doughnut';
  // `column` draws vertically; `bar`/`horizontalBar` draw sideways.
  const barDir = chartType === 'column' ? 'col' : 'bar';

  const isScatter = pptxType === 'scatter';
  if (isScatter && (!xValues || xValues.length !== categories.length)) {
    return { placed: false, pptxType: null, barDir: null };
  }
  const labels = categories.map((category) => truncate(normalizeText(String(category)), 60));

  const data = series.map((entry) => ({
    name: truncate(normalizeText(entry.name || 'Series'), 60) || 'Series',
    labels,
    values: labels.map((_, index) => (Number.isFinite(entry.values[index]) ? entry.values[index] : null)),
  }));
  if (isScatter) data.unshift({ name: 'X', labels, values: xValues });

  const legend = showLegend == null ? series.length > 1 || roundTypes : showLegend;
  const paletteSize = roundTypes ? categories.length : Math.max(series.length, 1);

  slide.addChart(pptxType, data, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    ...(pptxType === 'bar' ? { barDir } : {}),
    chartColors: chartPalette(theme, paletteSize),
    chartColorsOpacity: roundTypes ? 100 : undefined,
    showLegend: legend,
    legendPos: 'b',
    legendColor: theme.mutedText,
    legendFontFace: theme.fontBody,
    legendFontSize: 9,
    showTitle: Boolean(title),
    title: title ? truncate(normalizeText(title), 120) : undefined,
    titleColor: theme.text,
    titleFontFace: theme.fontHeading,
    titleFontSize: 12,
    showValue: showValues || roundTypes,
    displayBlanksAs: 'gap',
    dataLabelColor: roundTypes ? theme.background : theme.mutedText,
    dataLabelFontFace: theme.fontBody,
    dataLabelFontSize: 9,
    ...(roundTypes ? { dataLabelPosition: 'bestFit', holeSize: pptxType === 'doughnut' ? 55 : undefined } : {}),
    ...(hasAxes(pptxType)
      ? {
          catAxisLabelColor: theme.mutedText,
          catAxisLabelFontFace: theme.fontBody,
          catAxisLabelFontSize: 9,
          catAxisLineColor: theme.mutedText,
          valAxisLabelColor: theme.mutedText,
          valAxisLabelFontFace: theme.fontBody,
          valAxisLabelFontSize: 9,
          valAxisLineColor: theme.mutedText,
          valGridLine: { color: theme.mutedText, transparency: 75, width: 0.5 },
          catGridLine: { style: 'none' },
          barGapWidthPct: pptxType === 'bar' ? 60 : undefined,
          ...(pptxType === 'line' || pptxType === 'area'
            ? { lineSmooth: false, lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 5 }
            : {}),
        }
      : {}),
  });

  return { placed: true, pptxType, barDir: pptxType === 'bar' ? barDir : null };
}

export default { addChartElement, SUPPORTED_CHART_TYPES };
