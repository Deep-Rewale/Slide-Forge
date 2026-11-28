/**
 * Source references — the bridge from extracted content back to its origin.
 *
 * Every block, section, table and image produced by a parser carries a
 * `source` describing exactly where in the original file it came from:
 *
 *   pdf   { page }                       1-based page number
 *   docx  { paragraphIndex }             0-based block index in the body
 *   xlsx  { sheet, cell }                worksheet name + A1-style cell
 *   pptx  { slide, elementIndex }        1-based slide, 0-based shape index
 *   image { textRegion }                 { x, y, width, height } in pixels
 *   csv   { row }                        1-based row number
 *   txt   { line }                       1-based line number
 *
 * References are built by the parsers through the constructors below (so the
 * shape lives in exactly one place) and are *collected* from the normalized
 * document after extraction — which is what guarantees they survive
 * normalization: they are derived from the content that was kept.
 */
import { EXTRACTION_LIMITS } from '../config/constants.js';

/** Constructors, one per supported format. */
export const src = Object.freeze({
  pdf: (page) => ({ format: 'pdf', page }),
  docx: (paragraphIndex) => ({ format: 'docx', paragraphIndex }),
  xlsx: (sheet, cell) => ({ format: 'xlsx', sheet, cell }),
  pptx: (slide, elementIndex) =>
    elementIndex == null ? { format: 'pptx', slide } : { format: 'pptx', slide, elementIndex },
  image: (textRegion) => ({ format: 'image', textRegion }),
  csv: (row) => ({ format: 'csv', row }),
  txt: (line) => ({ format: 'txt', line }),
});

/**
 * Walk a normalized document and collect every distinct reference.
 * Deduplicated, capped at EXTRACTION_LIMITS.maxSourceReferences.
 */
export function collect(document) {
  const {
    textBlocks = [],
    sections = [],
    tables = [],
    images = [],
    sheets = [],
  } = document || {};

  const seen = new Set();
  const references = [];

  const add = (reference) => {
    if (!reference || typeof reference !== 'object') return;
    if (references.length >= EXTRACTION_LIMITS.maxSourceReferences) return;
    const key = JSON.stringify(reference);
    if (seen.has(key)) return;
    seen.add(key);
    references.push(reference);
  };

  for (const block of textBlocks) add(block.source);
  for (const section of sections) add(section.source);
  for (const table of tables) add(table.source);
  for (const image of images) add(image.source);
  for (const sheet of sheets) add(sheet.source);

  return references;
}

/** Human-readable label for the document inspector. */
export function describe(reference) {
  if (!reference || typeof reference !== 'object') return '';
  switch (reference.format) {
    case 'pdf':
      return `Page ${reference.page}`;
    case 'docx':
      return `Paragraph ${Number(reference.paragraphIndex) + 1}`;
    case 'xlsx':
      return `Sheet "${reference.sheet}" · ${reference.cell}`;
    case 'pptx':
      return reference.elementIndex == null
        ? `Slide ${reference.slide}`
        : `Slide ${reference.slide} · shape ${Number(reference.elementIndex) + 1}`;
    case 'image': {
      const region = reference.textRegion;
      if (!region) return 'Image';
      return `Text region ${Math.round(region.x)},${Math.round(region.y)} (${Math.round(region.width)}×${Math.round(region.height)})`;
    }
    case 'csv':
      return `Row ${reference.row}`;
    case 'txt':
      return `Line ${reference.line}`;
    default:
      return '';
  }
}

export default { src, collect, describe };
