import { effectiveChartType } from '../planEditing.js';
import { measureTable } from '../pptx/elements/tableElement.js';
import { deriveChartData, deriveTableData, gridCandidates } from '../pptx/pptxData.js';
import { QUALITY_THRESHOLDS as limits } from './qualityRules.js';

const pictureTypes = /^image\/(?:png|jpeg|jpg|webp|gif|bmp)$/i;
const finite = Number.isFinite;
const present = (cell) => String(cell ?? '').trim().length > 0;
const gridKey = ({ fileId, kind, grid, name }) => JSON.stringify([fileId, kind, grid ?? name]);
const missingLabels = (items) => items.flatMap((item, index) => present(item) ? [] : [index + 1]);

export function resolveQualityAssets(slides, documents) {
  const chartCache = new Map();
  const tableCache = new Map();
  const grids = new Map(slides.some(({ type, chartData, design }) => !design && type === 'chart' && !chartData)
    ? gridCandidates(documents).map((grid) => [gridKey(grid), grid.body.length]) : []);
  const hasImage = documents.some(({ images }) => images?.some(({ contentType }) => pictureTypes.test(contentType)));
  return slides.map((slide) => {
    if (slide.design) return { preview: null, type: effectiveChartType(slide) };
    if (slide.type === 'image') return { preview: hasImage ? true : null };
    const references = JSON.stringify(slide.sourceReferences.map(({ fileId, format, sheet }) => [fileId, format, sheet]));
    if (slide.type === 'chart') {
      const type = effectiveChartType(slide);
      if (slide.chartData) return { preview: slide.chartData, type };
      const key = `${type}:${references}`;
      if (!chartCache.has(key)) chartCache.set(key, deriveChartData({ slide, sourceDocuments: documents, fallbackChartType: type }));
      const preview = chartCache.get(key);
      return { preview, type, sourceCategoryCount: preview?.source ? grids.get(gridKey(preview.source)) : undefined };
    }
    if (slide.type === 'table' || slide.type === 'appendix') {
      if (slide.tableData) return { preview: slide.tableData };
      if (!tableCache.has(references)) tableCache.set(references, deriveTableData({ slide, sourceDocuments: documents }));
      return { preview: tableCache.get(references) };
    }
    return { preview: null };
  });
}

export function checkChart({ preview: data, type, sourceCategoryCount }, number, add) {
  if (!data) {
    add('missing-chart-data', number, { chartType: type, seriesCount: 0 });
    return;
  }
  const categories = data.categories ?? [];
  const series = data.series ?? [];
  if (!categories.length || !series.length) add('missing-chart-data', number, {
    chartType: type, seriesCount: series.length, categoryCount: categories.length,
  });
  const categoryCount = sourceCategoryCount ?? categories.length;
  if (categoryCount > limits.chartCategories) add('excessive-chart-categories', number, {
    categoryCount, plottedCategoryCount: categories.length, threshold: limits.chartCategories,
  });
  const categoryIndices = type === 'scatter' ? [] : missingLabels(categories);
  const seriesIndices = missingLabels(series.map(({ name }) => name));
  if (categoryIndices.length || seriesIndices.length) add('missing-chart-labels', number, {
    categoryIndices: categoryIndices.slice(0, 60), seriesIndices: seriesIndices.slice(0, 60),
  });
  const values = series.map((entry) => entry.values ?? []);
  const numericPoints = values.map((list) => list.filter(finite).length);
  const emptySeries = numericPoints.flatMap((count, index) => count ? [] : [index + 1]);
  if (emptySeries.length) add('empty-chart-series', number, { seriesIndices: emptySeries.slice(0, 60) });
  const paired = type === 'scatter'
    ? values.map((list) => list.filter((value, index) => finite(value) && finite(data.xValues?.[index])).length)
    : numericPoints;
  const ring = type === 'pie' || type === 'doughnut';
  const badShape = values.some((list) => list.length !== categories.length || list.some((value) => value !== null && !finite(value)));
  const badX = type === 'scatter' && (data.xValues?.length !== categories.length
    || data.xValues.some((value) => value !== null && !finite(value)));
  const insufficient = ring
    ? !values.some((list) => list.every((value) => value === null || (finite(value) && value >= 0)) && list.some((value) => value > 0))
    : !paired.some((count) => count >= 2);
  if (badShape || badX || insufficient || categories.length < 2) add('invalid-chart-data', number, {
    chartType: type, categoryCount: categories.length, valueCounts: values.map(({ length }) => length).slice(0, 60),
    usablePoints: paired.slice(0, 60), shapeMismatch: badShape || badX, insufficient,
  });
}

export function checkTable(data, box, number, renderLimits, add) {
  const header = data?.header ?? [];
  const rows = data?.rows ?? [];
  if (!rows.some((row) => row.some(present))) add('empty-table', number, { rowCount: rows.length });
  if (!box || !data) return;
  const metrics = measureTable({ header, rows, box, maxRows: renderLimits.tableRows, maxColumns: renderLimits.tableColumns });
  const { columnCount, columns, rowLimit, fontSize } = metrics;
  const headerIndices = missingLabels(Array.from({ length: columnCount }, (_, index) => header[index]));
  if (headerIndices.length) add('missing-table-headers', number, { columnCount, headerIndices: headerIndices.slice(0, 60) });
  if (rows.length > rowLimit) add('excessive-table-rows', number, { rowCount: rows.length, threshold: rowLimit });
  if (columnCount > columns) add('excessive-table-columns', number, { columnCount, threshold: columns });
  if (rows.length && fontSize < limits.tableFont) add('small-table-text', number, {
    points: fontSize, threshold: limits.tableFont, visibleColumnCount: columns,
  });
}
