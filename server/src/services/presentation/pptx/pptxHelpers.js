/**
 * Text fitting, normalization and formatting helpers for the PPTX renderer.
 *
 * Everything here is deterministic and pure: given the same text and box,
 * the renderer always produces the same font size, line breaks and
 * truncation. These helpers are what make layouts "responsive" inside a
 * fixed 16:9 canvas — text shrinks to fit before it is ever truncated, and
 * truncation is always reported back as a warning by the caller.
 *
 * No colours or font names live here: those come from the theme.
 */

/** `#RRGGBB` or `RRGGBB` → `RRGGBB` (PptxGenJS' expected form). */
export function stripHash(color) {
  return String(color || '').replace(/^#/, '').toUpperCase();
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Linear blend of two hex colours: `t=0` → a, `t=1` → b. */
export function mix(colorA, colorB, t) {
  const a = stripHash(colorA);
  const b = stripHash(colorB);
  const parse = (hex) => [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
  const [r1, g1, b1] = parse(a.length === 6 ? a : '000000');
  const [r2, g2, b2] = parse(b.length === 6 ? b : 'FFFFFF');
  const channel = (first, second) =>
    Math.round(first + (second - first) * clamp(t, 0, 1))
      .toString(16)
      .padStart(2, '0');
  return `${channel(r1, r2)}${channel(g1, g2)}${channel(b1, b2)}`.toUpperCase();
}

const ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * Normalize AI/source text before it touches a slide.
 *
 * The plan's strings may contain stray markup or control characters from
 * the source documents — they are treated as untrusted plain text: tags are
 * stripped (never executed or passed through as XML), entities decoded to
 * their literal character, control characters removed, whitespace collapsed.
 */
export function normalizeText(input) {
  if (input == null) return '';
  let text = String(input);
  text = text.replace(/<[^>]*>/g, ' '); // strip any tags
  text = text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (match) => ENTITIES[match.toLowerCase()] ?? ' ');
  // Control characters (keep \n and \t).
  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  text = text.replace(/\r\n?/g, '\n');
  text = text.replace(/[ \t]+/g, ' ');
  text = text.replace(/ *\n */g, '\n');
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

/** Hard character cap with an ellipsis. */
export function truncate(text, maxChars) {
  const value = String(text ?? '');
  if (value.length <= maxChars) return value;
  return `${value.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

/**
 * Greedy word wrap at `maxChars`. A single word longer than the limit is
 * hard-split so no line can ever exceed the box.
 * @returns {string[]}
 */
export function wrapText(text, maxChars) {
  const limit = Math.max(1, Math.floor(maxChars));
  const lines = [];
  for (const paragraph of String(text ?? '').split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= limit) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      // Hard-split an over-long word.
      let remaining = word;
      while (remaining.length > limit) {
        lines.push(remaining.slice(0, limit));
        remaining = remaining.slice(limit);
      }
      current = remaining;
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

/**
 * Average glyph width as a fraction of the font size, per face. Used to
 * estimate how many characters fit on a line — good enough to size boxes
 * deterministically without measuring real font metrics.
 */
const FONT_WIDTH_FACTORS = {
  Calibri: 0.48,
  Arial: 0.55,
  Georgia: 0.53,
  'Trebuchet MS': 0.53,
  Verdana: 0.62,
  Tahoma: 0.56,
  'Times New Roman': 0.5,
  'Courier New': 0.6,
};

export function fontWidthFactor(fontFace) {
  return FONT_WIDTH_FACTORS[fontFace] ?? 0.52;
}

/** How many characters of `fontFace` fit on one line of `widthIn` inches. */
export function charsPerLine(widthIn, fontSizePt, fontFace) {
  const factor = fontWidthFactor(fontFace);
  return Math.max(4, Math.floor((widthIn * 72) / (fontSizePt * factor)));
}

/** Height in inches of `count` lines at `fontSizePt`. */
export function estimateHeightIn(count, fontSizePt, lineSpacing = 1.22) {
  return (count * fontSizePt * lineSpacing) / 72;
}

/**
 * Fit a block of text into a box: shrink the font (down to `minFontSize`)
 * until the wrapped text fits; only then truncate.
 *
 * @returns {{ text: string, fontSize: number, lineCount: number,
 *             truncated: boolean, overflow: boolean, shrunk: boolean }}
 * `overflow` is true only when content had to be cut — that is what the
 * caller turns into a TEXT_OVERFLOW warning.
 */
export function fitText({
  text,
  boxWidth,
  boxHeight,
  fontSize,
  minFontSize = 9,
  maxLines = null,
  fontFace = 'Calibri',
  lineSpacing = 1.22,
}) {
  const normalized = normalizeText(text);
  const limit = (size) => {
    const lines = wrapText(normalized, charsPerLine(boxWidth, size, fontFace));
    const capped = maxLines && lines.length > maxLines ? lines.slice(0, maxLines) : lines;
    return {
      lines: capped,
      truncated: Boolean(maxLines) && lines.length > maxLines,
      height: estimateHeightIn(capped.length, size, lineSpacing),
    };
  };

  let size = fontSize;
  while (size > minFontSize) {
    const attempt = limit(size);
    if (attempt.height <= boxHeight) {
      return {
        text: attempt.lines.join('\n'),
        fontSize: size,
        lineCount: attempt.lines.length,
        truncated: attempt.truncated,
        overflow: false,
        shrunk: size < fontSize,
      };
    }
    size -= 1;
  }

  // At the minimum size: keep as many lines as physically fit.
  const attempt = limit(minFontSize);
  const maxFit = Math.max(
    1,
    Math.floor((boxHeight + 0.01) / estimateHeightIn(1, minFontSize, lineSpacing)),
  );
  const fitted = attempt.lines.slice(0, Math.min(maxFit, maxLines ?? maxFit));
  if (fitted.length === 0) fitted.push(truncate(attempt.lines[0] || '', charsPerLine(boxWidth, minFontSize, fontFace)));
  const lastFits = fitted.length >= attempt.lines.length && !attempt.truncated;
  if (!lastFits) {
    const budget = charsPerLine(boxWidth, minFontSize, fontFace);
    fitted[fitted.length - 1] = truncate(fitted[fitted.length - 1], budget);
  }
  return {
    text: fitted.join('\n'),
    fontSize: minFontSize,
    lineCount: fitted.length,
    truncated: true,
    overflow: !lastFits,
    shrunk: true,
  };
}

/**
 * Fit a bullet list into a box. Shrinks the font first; if it still does
 * not fit, drops whole bullets from the end (reported as `dropped`) so the
 * slide never overlaps.
 *
 * @returns {{ items: { text: string, lineCount: number }[], fontSize: number,
 *             dropped: number, overflow: boolean, shrunk: boolean }}
 */
export function fitBulletList(items, { boxWidth, boxHeight, fontSize, minFontSize = 9, maxItems = 8, fontFace = 'Calibri', lineSpacing = 1.2 }) {
  const normalized = items.map((item) => normalizeText(item).replace(/\n+/g, ' ')).filter((item) => item.length > 0);
  const budget = Math.min(normalized.length, Math.max(1, maxItems));

  const layoutAt = (size) => {
    const wrapped = normalized.map((item) => wrapText(item, charsPerLine(boxWidth, size, fontFace)));
    const heights = wrapped.map((lines) => estimateHeightIn(lines.length, size, lineSpacing));
    const gap = (size * 0.55) / 72;
    return { wrapped, heights, gap };
  };

  let size = fontSize;
  while (size > minFontSize) {
    const { wrapped, heights, gap } = layoutAt(size);
    const total = heights.reduce((sum, height) => sum + height, 0) + gap * Math.max(0, budget - 1);
    if (total <= boxHeight) break;
    size -= 1;
  }

  const { wrapped, heights, gap } = layoutAt(size);
  const available = Math.min(budget, normalized.length);
  let total = -gap;
  let fitCount = 0;
  for (let index = 0; index < available; index += 1) {
    total += heights[index] + gap;
    if (total > boxHeight) break;
    fitCount += 1;
  }
  const count = Math.max(1, fitCount);

  return {
    items: wrapped.slice(0, count).map((lines, index) => ({
      // PptxGenJS turns hard line breaks into new bullet paragraphs.
      text: normalized[index],
      lineCount: lines.length,
    })),
    fontSize: size,
    dropped: normalized.length - count,
    overflow: false,
    shrunk: size < fontSize,
  };
}

/** Deterministic label derived from a refKey when the plan has no label. */
function labelFromRefKey(refKey) {
  const key = String(refKey || '').trim();
  if (!key) return '';
  let match = /^pdf:p(\d+)$/i.exec(key);
  if (match) return `Page ${match[1]}`;
  match = /^docx:p(\d+)$/i.exec(key);
  if (match) return `Paragraph ${match[1]}`;
  match = /^xlsx:([^!]+)!([A-Z]+\d+)$/i.exec(key);
  if (match) return `Sheet "${match[1]}" · ${match[2].toUpperCase()}`;
  match = /^csv:r(\d+)$/i.exec(key);
  if (match) return `Row ${match[1]}`;
  match = /^txt:l(\d+)$/i.exec(key);
  if (match) return `Line ${match[1]}`;
  match = /^pptx:s(\d+)/i.exec(key);
  if (match) return `Slide ${match[1]}`;
  return '';
}

/**
 * Consistent, compact source footer for a slide:
 * `Source: Q3_Report.pdf · Page 4` / `Sources: a.xlsx · Sheet "Revenue"!B7; …`
 *
 * References without a resolved file name are skipped and counted so the
 * caller can raise MISSING_SOURCE_REFERENCE. A missing human label falls back
 * to one derived deterministically from the refKey.
 *
 * @returns {{ text: string, missing: number, total: number, shown: number }}
 */
export function formatSourceFooter(references, { maxItems = 3, maxChars = 170 } = {}) {
  const refs = (references || []).filter((reference) => reference && typeof reference === 'object');
  let missing = 0;
  const entries = [];
  const seen = new Set();

  for (const reference of refs) {
    const fileName = String(reference.fileName || '').trim();
    let label = String(reference.label || '').trim();
    if (!label) label = labelFromRefKey(reference.refKey);
    if (!fileName || !label) {
      missing += 1;
      continue;
    }
    const entry = `${fileName} · ${label}`;
    if (seen.has(entry)) continue;
    seen.add(entry);
    entries.push(entry);
  }

  if (entries.length === 0) return { text: '', missing, total: refs.length, shown: 0 };

  const shown = entries.slice(0, maxItems);
  const remaining = entries.length - shown.length;
  const prefix = entries.length > 1 ? 'Sources: ' : 'Source: ';
  let text = `${prefix}${shown.join('; ')}${remaining > 0 ? ` +${remaining} more` : ''}`;
  text = truncate(text, maxChars);
  return { text, missing, total: refs.length, shown: shown.length };
}

/** Is this cell a plain number (optionally with separators, % or currency)? */
export function isNumericCell(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  const text = String(value ?? '').trim();
  if (!text) return false;
  return /^[+-]?[$€£]?\s*\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?\s*%?$/.test(text) ||
    /^[+-]?\d+(?:\.\d+)?\s*%?$/.test(text);
}

/** Parse a numeric cell into a finite number (null when not numeric). */
export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value ?? '')
    .replace(/[$€£,\s]/g, '')
    .replace(/%$/, '');
  if (cleaned === '' || !/^[+-]?\d*\.?\d+$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Speaker notes: plain text, bounded, never markup. */
export function normalizeNotes(input) {
  return truncate(normalizeText(input), 4000);
}

/**
 * URL-safe, filesystem-safe slug for the download filename
 * (`Regional Performance Review` → `regional-performance-review.pptx`).
 */
export function safeFileSlug(title, fallback = 'presentation') {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || fallback;
}

export default {
  stripHash,
  clamp,
  mix,
  normalizeText,
  truncate,
  wrapText,
  fontWidthFactor,
  charsPerLine,
  estimateHeightIn,
  fitText,
  fitBulletList,
  formatSourceFooter,
  isNumericCell,
  toNumber,
  normalizeNotes,
  safeFileSlug,
};
