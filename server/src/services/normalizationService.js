/**
 * Normalization — turns whatever a parser produced into the single document
 * shape the rest of the app consumes.
 *
 * Responsibilities:
 *   - provide every field, with empty arrays where the format has none
 *   - enforce EXTRACTION_LIMITS so one huge file can never push a document
 *     past MongoDB's size limit or stall a later phase
 *   - derive source references from the content that actually survived, so
 *     references can never drift from the blocks they describe
 *   - compute stats for the inspector
 */
import { EXTRACTION_LIMITS } from '../config/constants.js';
import sourceReferenceService from './sourceReferenceService.js';
import { clampText } from './parsers/helpers.js';

const limits = EXTRACTION_LIMITS;

/** Slice a list to a cap, reporting whether anything was dropped. */
function capList(list, max) {
  const items = Array.isArray(list) ? list : [];
  return { items: items.slice(0, max), truncated: items.length > max };
}

function capTextBlocks(blocks) {
  const { items, truncated } = capList(blocks, limits.maxTextBlocks);
  const output = [];

  for (const block of items) {
    if (!block || typeof block !== 'object') continue;
    const text = clampText(block.text, limits.maxTextBlockChars);
    if (!text) continue;
    output.push({
      type: typeof block.type === 'string' ? block.type : 'paragraph',
      ...(Number.isFinite(block.level) ? { level: Math.min(6, Math.max(1, block.level)) } : {}),
      text,
      ...(block.source && typeof block.source === 'object' ? { source: block.source } : {}),
    });
  }

  return { output, truncated: truncated || output.length !== items.length };
}

function capSections(sections) {
  const { items, truncated } = capList(sections, limits.maxSections);
  const output = [];

  for (const section of items) {
    if (!section || typeof section !== 'object') continue;
    const title = clampText(section.title, 500);
    if (!title) continue;
    output.push({
      title,
      level: Number.isFinite(section.level) ? Math.min(6, Math.max(1, section.level)) : 1,
      text: clampText(section.text, limits.maxTextBlockChars),
      ...(section.source && typeof section.source === 'object' ? { source: section.source } : {}),
    });
  }

  return { output, truncated: truncated || output.length !== items.length };
}

function capCell(value) {
  return clampText(value, 500);
}

function capTables(tables) {
  const { items, truncated } = capList(tables, limits.maxTables);
  const output = [];

  for (const table of items) {
    if (!table || typeof table !== 'object') continue;

    const rawHeader = Array.isArray(table.header) ? table.header : [];
    const rawRows = Array.isArray(table.rows) ? table.rows : [];

    // The table's own width — never padded up to the global cap, or a
    // 4-column CSV would ship 60 cells per row.
    let width = Math.min(rawHeader.length, limits.maxTableCols);
    for (const row of rawRows) {
      const length = Array.isArray(row)
        ? Math.min(row.length, limits.maxTableCols)
        : 0;
      if (length > width) width = length;
    }

    const header = Array.from(
      { length: width },
      (_, index) => capCell(rawHeader[index]),
    );

    const rows = rawRows.slice(0, limits.maxTableRows).map((row) =>
      Array.from({ length: width }, (_, index) =>
        capCell(Array.isArray(row) ? row[index] : ''),
      ),
    );

    output.push({
      name: clampText(table.name, 200),
      header,
      rows,
      rowCount: rows.length + (header.some((cell) => cell !== '') ? 1 : 0),
      columnCount: width,
      ...(table.source && typeof table.source === 'object' ? { source: table.source } : {}),
    });
  }

  return { output, truncated };
}

function capImages(images) {
  const { items, truncated } = capList(images, limits.maxImages);
  const output = [];

  for (const image of items) {
    if (!image || typeof image !== 'object') continue;
    output.push({
      name: clampText(image.name, 200),
      ...(typeof image.alt === 'string' ? { alt: image.alt } : {}),
      ...(typeof image.contentType === 'string' ? { contentType: image.contentType } : {}),
      ...(Number.isFinite(image.size) ? { size: image.size } : {}),
      ...(Number.isFinite(image.width) ? { width: image.width } : {}),
      ...(Number.isFinite(image.height) ? { height: image.height } : {}),
      ...(image.ocr && typeof image.ocr === 'object' ? { ocr: image.ocr } : {}),
      ...(image.source && typeof image.source === 'object' ? { source: image.source } : {}),
    });
  }

  return { output, truncated };
}

function capSheets(sheets) {
  const { items, truncated } = capList(sheets, limits.maxSheets);
  const output = [];

  for (const sheet of items) {
    if (!sheet || typeof sheet !== 'object') continue;

    const rawRows = Array.isArray(sheet.rows) ? sheet.rows : [];

    // Preserve the sheet's own width; only the row count/column count are
    // bounded here, never inflated to the global cap.
    let width = Math.min(Number(sheet.columnCount) || 0, limits.maxTableCols);
    for (const row of rawRows) {
      const length = Array.isArray(row)
        ? Math.min(row.length, limits.maxTableCols)
        : 0;
      if (length > width) width = length;
    }

    const rows = rawRows.slice(0, limits.maxTableRows).map((row) =>
      Array.from({ length: width }, (_, index) =>
        capCell(Array.isArray(row) ? row[index] : ''),
      ),
    );

    output.push({
      name: clampText(sheet.name, 200),
      rowCount: rows.length,
      columnCount: width,
      rows,
      ...(sheet.source && typeof sheet.source === 'object' ? { source: sheet.source } : {}),
    });
  }

  return { output, truncated };
}

/**
 * Keep metadata small and JSON-safe: strings capped, depth bounded.
 * Small nested objects (like an OCR summary) keep their structure — only
 * values past the depth cap collapse to a string.
 */
function sanitizeValue(value, depth) {
  if (value == null) return undefined;
  if (typeof value === 'string') return clampText(value, limits.maxMetadataChars);
  if (typeof value === 'number' || typeof value === 'boolean') return value;

  if (depth >= 3) {
    const flat = JSON.stringify(value);
    return typeof flat === 'string' ? clampText(flat, limits.maxMetadataChars) : undefined;
  }

  if (Array.isArray(value)) {
    return value
      .slice(0, 50)
      .map((entry) => sanitizeValue(entry, depth + 1))
      .filter((entry) => entry !== undefined);
  }

  if (typeof value === 'object') {
    const output = {};
    for (const key of Object.keys(value).slice(0, 40)) {
      const sanitized = sanitizeValue(value[key], depth + 1);
      if (sanitized !== undefined) output[key] = sanitized;
    }
    return output;
  }

  return undefined;
}

function sanitizeMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const sanitized = sanitizeValue(value, 0);
  return sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized) ? sanitized : {};
}

/**
 * Build the DocumentContent record from a parser result.
 *
 * @param {{ parsed: object, file: object }} input  parser output + the upload record
 * @returns {object} fields ready for DocumentContent.create()
 */
export function normalize({ parsed, file }) {
  const source = parsed || {};

  const blocks = capTextBlocks(source.textBlocks);
  const sections = capSections(source.sections);
  const tables = capTables(source.tables);
  const images = capImages(source.images);
  const sheets = capSheets(source.sheets);

  const document = {
    textBlocks: blocks.output,
    sections: sections.output,
    tables: tables.output,
    images: images.output,
    sheets: sheets.output,
  };

  const sourceReferences = sourceReferenceService.collect(document);

  let characters = 0;
  let words = 0;
  for (const block of document.textBlocks) {
    characters += block.text.length;
    words += block.text.split(/\s+/).filter(Boolean).length;
  }

  const truncated =
    blocks.truncated ||
    sections.truncated ||
    tables.truncated ||
    images.truncated ||
    sheets.truncated ||
    sourceReferences.length >= limits.maxSourceReferences;

  return {
    file: file._id,
    project: file.project,
    fileName: file.originalName,
    fileType: file.extension,
    metadata: sanitizeMetadata(source.metadata),
    ...document,
    sourceReferences,
    stats: {
      textBlockCount: document.textBlocks.length,
      sectionCount: document.sections.length,
      tableCount: document.tables.length,
      imageCount: document.images.length,
      sheetCount: document.sheets.length,
      sourceReferenceCount: sourceReferences.length,
      characterCount: characters,
      wordCount: words,
      truncated,
    },
  };
}

export default { normalize };
