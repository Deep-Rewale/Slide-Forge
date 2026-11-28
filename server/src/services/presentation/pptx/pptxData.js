/**
 * Deterministic derivation of chart/table/image inputs from the source
 * documents (Phase 4 data layer).
 *
 * AI-created PresentationPlans describe what should be shown; editor
 * overrides can supply verified, manually edited data. This module recovers
 * default data for both the preview and the export — grids from
 * spreadsheets and tables, image bytes the extraction pipeline already
 * stored — so a chart or table in the deck always shows real source values.
 *
 * Rules:
 *   - nothing is invented, estimated or fetched from the internet;
 *   - a slide's own source references win when choosing among candidates;
 *   - every choice is deterministic (explicit ordering, no randomness);
 *   - when no usable data exists, callers get `null` and raise
 *     MISSING_CHART_DATA / MISSING_IMAGE instead of faking a visual.
 */
import { toNumber } from './pptxHelpers.js';

/** Every grid (sheet or table) in the source documents, in document order. */
export function gridCandidates(sourceDocuments = []) {
  const candidates = [];
  for (const document of sourceDocuments) {
    const fileId = String(document.file ?? document.fileId ?? '');
    const fileName = String(document.fileName || 'source file');
    for (const sheet of document.sheets || []) {
      const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
      if (rows.length < 2) continue;
      candidates.push({
        fileId,
        fileName,
        kind: 'sheet',
        name: String(sheet.name || 'Sheet'),
        header: rows[0].map((cell) => String(cell ?? '')),
        body: rows.slice(1).map((row) => row.map((cell) => String(cell ?? ''))),
      });
    }
    for (const table of document.tables || []) {
      const rows = Array.isArray(table.rows) ? table.rows : [];
      if (rows.length < 1) continue;
      candidates.push({
        fileId,
        fileName,
        kind: 'table',
        name: String(table.name || 'Table'),
        header: (table.header || []).map((cell) => String(cell ?? '')),
        body: rows.map((row) => row.map((cell) => String(cell ?? ''))),
      });
    }
  }
  return candidates;
}

/**
 * Rank candidates for one slide: references cited by the slide score
 * highest, then grids with more numeric series, then larger grids.
 * Ties break on document order so the result is reproducible.
 */
function rankCandidates(candidates, slide) {
  const refs = slide?.sourceReferences || [];
  const referencedFiles = new Set(refs.map((reference) => String(reference.fileId)));
  const referencedSheets = new Set(refs
    .filter((reference) => reference.format === 'xlsx' && reference.sheet)
    .map((reference) => `${reference.fileId}:${reference.sheet}`));

  return candidates
    .map((candidate, index) => {
      let score = 0;
      if (referencedFiles.has(candidate.fileId)) score += 40;
      if (candidate.kind === 'sheet' && referencedSheets.has(`${candidate.fileId}:${candidate.name}`)) score += 60;
      const profile = numericProfile(candidate);
      score += Math.min(profile.series.length, 4) * 10;
      score += Math.min(profile.categories.length, 12);
      return { candidate, score, index, profile };
    })
    .sort((a, b) => (b.score - a.score) || (a.index - b.index));
}

/** Category labels + numeric series for one grid (null when unusable). */
export function numericProfile(candidate) {
  const header = candidate.header;
  const body = candidate.body;
  const columnCount = Math.max(header.length, ...body.map((row) => row.length), 0);
  const categories = body.map((row) => String(row[0] ?? '').trim());
  const series = [];

  for (let column = 1; column < columnCount; column += 1) {
    const values = body.map((row) => toNumber(row[column]));
    const numericCount = values.filter((value) => value !== null).length;
    if (numericCount < 2 || values.slice(0, 12).filter((value) => value !== null).length < 2) continue;
    series.push({
      name: String(header[column] || `Series ${column + 1}`).trim() || `Series ${column + 1}`,
      values,
    });
    if (series.length >= 4) break;
  }

  return { categories, series };
}

/**
 * Chart data for one slide, or `null` when the sources hold no usable
 * numeric grid (the renderer then falls back to an insight slide and
 * raises MISSING_CHART_DATA).
 *
 * @returns {{ chartType, title, categories, series, source } | null}
 */
export function deriveChartData({ slide, sourceDocuments = [], fallbackChartType = 'bar' }) {
  const candidates = gridCandidates(sourceDocuments);
  if (candidates.length === 0) return null;

  const ranked = rankCandidates(candidates, slide);
  let best = null;
  const scatter = fallbackChartType === 'scatter';

  for (const entry of ranked) {
    const { candidate, profile, score } = entry;
    if (profile.series.length === 0 || profile.categories.length < 2) continue;
    const categories = profile.categories.slice(0, 12);
    let series = profile.series.map((item) => ({ ...item, values: item.values.slice(0, categories.length) }));
    let xValues;
    if (scatter) {
      xValues = categories.map(toNumber);
      if (xValues.some((value) => value === null)) {
        if (series.length < 2) continue;
        xValues = series.shift().values;
      }
    }
    if (fallbackChartType === 'pie' || fallbackChartType === 'doughnut') {
      series = series.filter(({ values }) =>
        values.every((value) => value === null || value >= 0) && values.some((value) => value > 0),
      ).slice(0, 1);
      if (!series.length) continue;
    }
    if (!best || score > best.score) best = { candidate, categories, series, xValues, score };
  }

  if (!best) return null;

  return {
    chartType: fallbackChartType,
    title: slide.title || best.candidate.name,
    categories: best.categories,
    series: best.series,
    xValues: best.xValues,
    source: {
      fileId: best.candidate.fileId,
      fileName: best.candidate.fileName,
      grid: best.candidate.name,
      kind: best.candidate.kind,
    },
  };
}

/**
 * Table data for one slide, or `null` when no source table exists.
 * Row/column caps are applied by the table element (which reports
 * TABLE_TRUNCATED / TABLE_SPLIT as warnings).
 *
 * @returns {{ header: string[], rows: string[][], source } | null}
 */
export function deriveTableData({ slide, sourceDocuments = [] }) {
  const candidates = gridCandidates(sourceDocuments).filter((candidate) => candidate.body.length > 0);
  if (candidates.length === 0) return null;

  const ranked = rankCandidates(candidates, slide);
  const chosen = ranked[0].candidate;

  return {
    header: chosen.header,
    rows: chosen.body,
    source: {
      fileId: chosen.fileId,
      fileName: chosen.fileName,
      grid: chosen.name,
      kind: chosen.kind,
    },
  };
}

/**
 * Image candidates for one slide, best first: images from files the slide
 * cites, then any extracted image. Entries carry the resolved bytes the
 * extraction pipeline stored (`imageBytes`), never a path.
 *
 * @returns {{ image: { contentType, data }, fileName, fileId }[]}
 */
export function imageCandidatesFor({ slide, sourceDocuments = [], limit = 4 }) {
  const refs = slide?.sourceReferences || [];
  const referencedFiles = new Set(refs.map((reference) => String(reference.fileId)));
  const candidates = [];

  sourceDocuments.forEach((document, documentIndex) => {
    const fileId = String(document.file ?? document.fileId ?? '');
    const images = document.images || [];
    const bytes = document.imageBytes || [];
    images.forEach((image, imageIndex) => {
      const resolved = bytes[imageIndex];
      if (!resolved || !resolved.data) return;
      candidates.push({
        documentIndex,
        imageIndex,
        fileId,
        fileName: String(document.fileName || 'source file'),
        preferred: referencedFiles.has(fileId) ? 0 : 1,
        image: { contentType: resolved.contentType || image.contentType || '', data: resolved.data },
      });
    });
  });

  candidates.sort((a, b) => (a.preferred - b.preferred) || (a.documentIndex - b.documentIndex) || (a.imageIndex - b.imageIndex));
  return candidates.slice(0, Math.max(1, limit));
}

export default { gridCandidates, deriveChartData, deriveTableData, imageCandidatesFor };
