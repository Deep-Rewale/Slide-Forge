import { horizontalChart, polar, stacked } from '../design/visualization/charts.js';

export function addVisualizationChart(slide, element, frame) {
  const { chartType, data, scale, xScale, typography, points, plot, style, visual } = element;
  const sideways = horizontalChart(chartType);
  const round = polar(chartType);
  const scatter = chartType === 'scatter';
  const line = chartType === 'line';
  const type = round || scatter || line || chartType === 'area' ? chartType : 'bar';
  // The categorical writer uses `value || ''` for worksheet cells.
  // A truthy spelling of zero still emits a numeric Excel cell.
  const series = data.series.map(({ name, values }) => ({
    name, values: values.map((number) => number === 0 ? '0' : number), labels: [...data.categories],
  }));
  const chartColors = visual.highlight !== undefined && ['bar', 'column'].includes(chartType) && series.length === 1
    ? data.categories.map((_, i) => i === visual.highlight ? style.ink : style.series[0])
    : round || series.length > 1 ? style.series : style.series.slice(0, 1);
  const settings = {
    ...frame, layout: plot, barDir: sideways ? 'bar' : 'col', barGrouping: stacked(chartType) ? 'stacked' : 'clustered',
    overlap: stacked(chartType) ? 100 : 0, barGapWidthPct: style.gap,
    catAxisOrientation: sideways ? 'maxMin' : 'minMax', catAxisLabelPos: 'low', catAxisLabelRotate: 0,
    catAxisLineShow: true, valAxisLineShow: true, displayBlanksAs: 'gap',
    catAxisLabelFontFace: typography.face, catAxisLabelFontSize: points, catAxisLabelColor: style.ink,
    valAxisLabelFontFace: typography.face, valAxisLabelFontSize: points, valAxisLabelColor: style.ink,
    valAxisMinVal: scale.min, valAxisMaxVal: scale.max, valAxisMajorUnit: scale.step,
    valAxisNumFmt: '0.######', catAxisNumFmt: '0.######',
    catAxisLineColor: style.ink, valAxisLineColor: style.ink,
    catGridLine: { style: 'none' }, valGridLine: { color: style.grid, width: .45 },
    chartColors, chartArea: { fill: { color: style.fill }, roundedCorners: false }, plotArea: { fill: { color: style.fill } },
    showLegend: visual.legend, legendPos: 'b', legendFontFace: typography.face, legendFontSize: points, legendColor: style.ink,
    showValue: visual.showValues, showPercent: false, showLabel: false, dataLabelFontFace: typography.face,
    dataLabelFontSize: points, dataLabelColor: visual.labelInk, dataLabelFormatCode: 'General',
    ...(visual.showValues && { dataLabelPosition: round ? 'bestFit' : 'outEnd' }),
    ...(round && { holeSize: 54, firstSliceAng: 0 }),
    ...(line || scatter ? { lineSize: scatter ? 0 : style.line, lineDataSymbol: 'circle', lineDataSymbolSize: 5, lineSmooth: false } : {}),
    ...(xScale && { catAxisMinVal: xScale.min, catAxisMaxVal: xScale.max, catAxisMajorUnit: xScale.step }),
  };
  if (chartType === 'combination') {
    slide.addChart([
      { type: 'bar', data: [series[0]], options: { chartColors: [style.series[0]] } },
      { type: 'line', data: [series[1]], options: { chartColors: [style.series[1]], lineSize: style.line,
        lineDataSymbol: 'diamond', lineDataSymbolSize: 6, lineDash: 'dash', lineSmooth: false } },
    ], settings);
    return;
  }
  if (scatter) {
    slide.addChart(type, [{ name: visual.xLabel, values: [...data.xValues], labels: [] }, ...series], settings);
    return;
  }
  slide.addChart(type, series, settings);
}
