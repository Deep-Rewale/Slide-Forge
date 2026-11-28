/**
 * Small helpers shared by the format parsers.
 *
 * Kept deliberately tiny: only logic that two or more parsers genuinely need
 * lives here, so each parser stays readable on its own.
 */
import { EXTRACTION_LIMITS } from '../../config/constants.js';

/** Normalize a value that may be a single node or an array of nodes. */
export function toArray(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

/** Collapse runs of whitespace and trim. */
export function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

/** Bound a string to the extraction limit, marking truncation. */
export function clampText(value, max = EXTRACTION_LIMITS.maxTextBlockChars) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

/** 1-based spreadsheet column letters: 1 → A, 27 → AA. */
export function columnLetter(index) {
  let n = Math.max(1, Math.floor(index));
  let letters = '';
  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/**
 * Group flat heading-delimited blocks into sections.
 *
 * A section starts at each heading block and stays open until the next
 * heading of the same or higher level; deeper headings nest inside it. Every
 * open section receives each following block, so a parent section contains
 * its subsections' text as well as its own. Capped while building so a
 * pathological document cannot allocate thousands of sections — the
 * textBlocks array remains the complete record.
 */
export function sectionsFromHeadings(blocks, options = {}) {
  const maxSections = options.maxSections ?? EXTRACTION_LIMITS.maxSections;
  const maxChars = options.maxChars ?? EXTRACTION_LIMITS.maxTextBlockChars;

  const sections = [];
  const open = []; // stack of sections still accepting text

  for (const block of blocks) {
    if (block.type === 'heading') {
      const level = block.level || 1;
      // A heading closes every section at its own level or deeper.
      while (open.length > 0 && open[open.length - 1].level >= level) open.pop();

      if (sections.length >= maxSections) continue;

      const section = {
        title: block.text,
        level,
        text: '',
        source: block.source,
      };
      sections.push(section);
      open.push(section);
      continue;
    }

    for (const section of open) {
      if (section.text.length >= maxChars) continue;
      section.text = section.text ? `${section.text} ${block.text}` : block.text;
      if (section.text.length > maxChars) section.text = section.text.slice(0, maxChars);
    }
  }

  return sections;
}

export default { toArray, cleanText, clampText, columnLetter, sectionsFromHeadings };
