import { PLANNING_LIMITS } from '../../config/constants.js';
import ApiError from '../../utils/ApiError.js';
import { refKey, buildFileCatalog, catalogKey, mergeCatalogs } from './citations.js';

/**
 * Document digest — turns normalized DocumentContent records into the
 * bounded, source-referenced text the AI actually sees.
 *
 * Design rules:
 *   - every content line is prefixed with `[fileId::refKey]`, so the model
 *     can only cite references that exist (they came from us)
 *   - content that appears twice in a document (CSV table rows vs. their
 *     per-row text blocks, spreadsheet rows vs. the sheet grid) is emitted
 *     once fully and once as a bounded excerpt — no unbounded duplication
 *   - the result is packed into analysis units of at most
 *     `maxContextChars` each; the total is capped at
 *     `maxTotalContextChars` and rejected (422) beyond that, so one request
 *     can never send an unbounded amount of source material to the AI
 */
const LINE_TEXT_CLAMP = 400;
const TABLE_ROWS_EMITTED = 8;
const SHEET_GRID_ROWS = 3;
const MAX_METADATA_ENTRIES = 12;

/** Prefix a line with its citation token when it has a source reference. */
function formatLine(fileId, reference, text) {
  const key = reference ? refKey(reference) : '';
  return key ? `[${fileId}::${key}] ${text}` : text;
}

function scalarEntries(metadata) {
  const entries = [];
  for (const [key, value] of Object.entries(metadata || {})) {
    if (entries.length >= MAX_METADATA_ENTRIES) break;
    if (typeof value === 'string') {
      if (value) entries.push(`${key}: ${value.slice(0, 200)}`);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      entries.push(`${key}: ${value}`);
    }
  }
  return entries;
}

function clamp(value, max = LINE_TEXT_CLAMP) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * Emit one document's digest lines plus every reference those lines cite.
 * @returns {{ fileId, fileName, fileType, lines, references }}
 */
function emitDocument(document, { selected, onExcerpt } = {}) {
  const fileId = String(document.file);
  const fileName = document.fileName || 'untitled';
  const fileType = document.fileType || 'file';
  const lines = [];
  const references = [];
  const seenRefs = new Set();

  const emit = (reference, text) => {
    lines.push(formatLine(fileId, reference, text));
    if (reference) {
      const key = refKey(reference);
      if (key && !seenRefs.has(key)) {
        seenRefs.add(key);
        references.push(reference);
      }
    }
  };
  function addExcerpt(reference, text) {
    const key = refKey(reference);
    if (!selected.has(key)) return;
    onExcerpt(buildFileCatalog({ fileId, fileName, references: [reference] }).get(catalogKey(fileId, key)), clamp(text, 160));
    selected.delete(key);
  }
  // Critique shares the planning text formatting and locator catalog, but
  // extracts only requested positions, never building a full planning digest.
  const output = selected ? addExcerpt : emit;

  if (!selected) {
    for (const entry of scalarEntries(document.metadata)) emit(null, entry);

    const stats = document.stats || {};
    emit(
      null,
      `CONTENT: ${stats.textBlockCount ?? 0} text blocks, ` +
        `${stats.sectionCount ?? 0} sections, ${stats.tableCount ?? 0} tables, ` +
        `${stats.sheetCount ?? 0} sheets, ${stats.imageCount ?? 0} images`,
    );
  }

  // Text blocks carry the bulk of the content, each with its parser-provided
  // reference (page, paragraph, row/line, cell, slide shape, text region).
  for (const block of document.textBlocks || []) {
    if (selected && !selected.has(refKey(block.source))) continue;
    const kind =
      block.type === 'heading'
        ? `heading ${block.level || 1}`
        : block.type === 'bullet'
          ? 'bullet'
          : 'text';
    output(block.source, `(${kind}) ${clamp(block.text)}`);
  }

  // Sections are emitted as titles only — their text is derived from the
  // blocks above and would only duplicate it.
  for (const section of document.sections || []) {
    output(section.source, `section "${clamp(section.title, 200)}" (level ${section.level || 1})`);
  }

  // Tables: header plus a bounded row excerpt (structure for table/chart
  // recommendations; the full row data lives in the text blocks).
  for (const table of document.tables || []) {
    if (selected) {
      if (selected.has(refKey(table.source))) {
        output(table.source, `Table (${table.rowCount}×${table.columnCount}); headers: ${table.header?.slice(0, 6).map((cell) => clamp(cell, 24)).join(' | ') ?? ''}`);
      }
      continue;
    }
    emit(table.source, `TABLE "${clamp(table.name, 120)}" (${table.rowCount}×${table.columnCount})`);
    if (table.header?.some((cell) => cell !== '')) {
      emit(table.source, `header: ${table.header.map((cell) => clamp(cell, 80)).join(' | ')}`);
    }
    (table.rows || []).slice(0, TABLE_ROWS_EMITTED).forEach((row, index) => {
      emit(table.source, `row ${index + 1}: ${row.map((cell) => clamp(cell, 80)).join(' | ')}`);
    });
    if ((table.rows || []).length > TABLE_ROWS_EMITTED) {
      emit(null, `… ${table.rows.length - TABLE_ROWS_EMITTED} more rows omitted (see text blocks)`);
    }
  }

  // Spreadsheet grids: header-ish excerpt for column structure. Full row
  // data comes from the per-row text blocks (with cell-level references).
  for (const sheet of document.sheets || []) {
    output(sheet.source, `SHEET "${clamp(sheet.name, 120)}" (${sheet.rowCount}×${sheet.columnCount})`);
    if (selected) continue;
    (sheet.rows || []).slice(0, SHEET_GRID_ROWS).forEach((row, index) => {
      emit(sheet.source, `row ${index + 1}: ${row.map((cell) => clamp(cell, 80)).join(' | ')}`);
    });
    if ((sheet.rows || []).length > SHEET_GRID_ROWS) {
      emit(null, `… ${sheet.rows.length - SHEET_GRID_ROWS} more rows omitted (see text blocks)`);
    }
  }

  // Images: whatever OCR read out of them, with its text-region reference.
  for (const image of document.images || []) {
    const ocrText = image.ocr?.text || '';
    output(
      image.source,
      `IMAGE "${clamp(image.name, 120)}"${ocrText ? `: ${clamp(ocrText)}` : ' (no readable text)'}`,
    );
  }

  return { fileId, fileName, fileType, lines, references };
}

/** Return excerpts indexed by the exact planning catalog keys requested. */
export function excerptPlanningSources(documents, requested) {
  const excerpts = new Map();
  for (const document of documents) {
    const selected = requested.get(String(document.file));
    if (selected?.size) emitDocument(document, {
      selected: new Set(selected),
      onExcerpt: (entry, text) => excerpts.set(catalogKey(entry.fileId, entry.refKey), { entry, text }),
    });
  }
  return excerpts;
}

/** Split emitted lines into chunks of at most `maxChars` (line-aligned). */
function splitLines(lines, maxChars) {
  const chunks = [];
  let current = [];
  let chars = 0;

  for (const line of lines) {
    const size = line.length + 1;
    if (current.length > 0 && chars + size > maxChars) {
      chunks.push(current);
      current = [];
      chars = 0;
    }
    current.push(line);
    chars += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks.length > 0 ? chunks : [[]];
}

/**
 * Build the analysis units for one planning request.
 *
 * @param {object[]} documents  normalized DocumentContent records
 * @returns {{ units: Array<{ text: string, catalog: Map }>, catalog: Map, totalChars: number }}
 * @throws ApiError 422 when the source material exceeds the hard caps
 */
export function buildPlanningDigest(documents, limits = PLANNING_LIMITS) {
  const fileChunks = [];
  let totalChars = 0;

  for (const document of documents) {
    const emitted = emitDocument(document);
    const joined = emitted.lines.join('\n');
    totalChars += joined.length + 1;

    for (const lines of splitLines(emitted.lines, limits.maxContextChars)) {
      fileChunks.push({
        fileId: emitted.fileId,
        fileName: emitted.fileName,
        fileType: emitted.fileType,
        lines,
        references: emitted.references,
      });
    }
  }

  if (totalChars > limits.maxTotalContextChars) {
    throw ApiError.unprocessable(
      `The selected source material is too large for one planning request ` +
        `(${totalChars} characters; limit ${limits.maxTotalContextChars}). ` +
        'Select fewer or smaller files.',
    );
  }

  // Pack chunks into units, never exceeding the per-call context budget.
  const units = [];
  let current = { chunks: [], chars: 0 };
  const flush = () => {
    if (current.chunks.length === 0) return;
    const parts = [];
    for (const chunk of current.chunks) {
      parts.push(`FILE ${chunk.fileId}: ${chunk.fileName} (${chunk.fileType})`);
      parts.push(...chunk.lines);
      parts.push('');
    }
    units.push({
      text: parts.join('\n').trimEnd(),
      catalog: mergeCatalogs(
        current.chunks.map((chunk) =>
          buildFileCatalog({
            fileId: chunk.fileId,
            fileName: chunk.fileName,
            references: chunk.references,
          }),
        ),
      ),
    });
    current = { chunks: [], chars: 0 };
  };

  for (const chunk of fileChunks) {
    const size = chunk.lines.join('\n').length + 1;
    if (current.chunks.length > 0 && current.chars + size > limits.maxContextChars) {
      flush();
    }
    current.chunks.push(chunk);
    current.chars += size;
  }
  flush();

  if (units.length > limits.maxAnalysisUnits) {
    throw ApiError.unprocessable(
      `The selected source material would require ${units.length} analysis passes ` +
        `(limit ${limits.maxAnalysisUnits}). Select fewer files.`,
    );
  }

  const catalog = mergeCatalogs(units.map((unit) => unit.catalog));
  return { units, catalog, totalChars };
}

export default { buildPlanningDigest };
