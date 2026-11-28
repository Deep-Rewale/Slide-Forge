/**
 * PDF parser built on unpdf (pdf.js).
 *
 * Uses positioned text items rather than the flattened text dump, because
 * the geometry is what lets us rebuild lines, infer heading levels from font
 * size and cite the page a line came from.
 *
 * Known limitation: raster images embedded in a PDF are not extracted in
 * this phase — text, headings, sections and page references are.
 */
import fsp from 'node:fs/promises';
import { extractTextItems, getDocumentProxy, getMeta } from 'unpdf';
import { EXTRACTION_LIMITS } from '../../config/constants.js';
import { src } from '../sourceReferenceService.js';
import { cleanText, clampText, sectionsFromHeadings } from './helpers.js';

/** Assemble positioned items into lines, restoring inter-word spacing. */
function buildLines(items) {
  const lines = [];
  let text = '';
  let size = 0;
  let x = 0;
  let y = 0;
  let previous = null;

  const flush = () => {
    const value = cleanText(text);
    if (value) lines.push({ text: value, size, x, y });
    text = '';
    size = 0;
    previous = null;
  };

  for (const item of items) {
    const value = item.str;

    if (value && value.trim() !== '') {
      if (!text) {
        // Where the line starts — used later to tell wrapped lines from
        // column jumps when merging paragraphs.
        x = item.x ?? 0;
        y = item.y ?? 0;
      }
      if (previous && item.x > previous.x + previous.width + 1) text += ' ';
      text += value;
      size = Math.max(size, item.fontSize || 0);
      previous = item;
    }

    if (item.hasEOL) flush();
  }
  flush();

  return lines;
}

/** Most frequent line size — the body text of the document. */
function dominantSize(lines) {
  const counts = new Map();
  for (const line of lines) counts.set(line.size, (counts.get(line.size) || 0) + 1);

  let best = 0;
  let bestCount = -1;
  for (const [size, count] of counts) {
    // Ties resolve to the smaller size: body copy is usually the smaller one.
    if (count > bestCount || (count === bestCount && size < best)) {
      best = size;
      bestCount = count;
    }
  }
  return best || 12;
}

export default {
  id: 'pdf',

  async parse({ filePath }) {
    const buffer = await fsp.readFile(filePath);
    const pdf = await getDocumentProxy(new Uint8Array(buffer));

    const [{ totalPages, items }, meta] = await Promise.all([extractTextItems(pdf), getMeta(pdf)]);

    const pageLines = items.map((pageItems) => buildLines(pageItems));
    const allLines = pageLines.flat();
    const bodySize = dominantSize(allLines);

    // Heading candidates are lines set noticeably larger than the body text.
    const headingSizes = [
      ...new Set(
        allLines
          .filter((line) => line.size > bodySize * 1.15 && line.text.length <= 100)
          .map((line) => line.size),
      ),
    ].sort((a, b) => b - a);

    const levelFor = (size) => Math.min(6, headingSizes.indexOf(size) + 1);

    const textBlocks = [];
    // The paragraph block still accepting wrapped lines (never across pages).
    let openParagraph = null;
    let openLine = null;

    for (const [pageIndex, lines] of pageLines.entries()) {
      openParagraph = null;
      openLine = null;

      for (const line of lines) {
        const isHeading =
          headingSizes.length > 0 &&
          line.size > bodySize * 1.15 &&
          line.text.length <= 100 &&
          headingSizes.includes(line.size);

        if (!isHeading && openParagraph && openLine) {
          // Wrapped continuation: same left margin, normal leading distance.
          // A blank line or a column jump starts a new paragraph instead.
          const gap = openLine.y - line.y;
          const aligned = Math.abs(openLine.x - line.x) <= 2;
          const continues = aligned && gap > 0 && gap <= line.size * 1.75;
          if (continues) {
            openParagraph.text = clampText(`${openParagraph.text} ${line.text}`);
            openLine = line;
            continue;
          }
        }

        if (textBlocks.length >= EXTRACTION_LIMITS.maxTextBlocks) break;

        const block = {
          type: isHeading ? 'heading' : 'paragraph',
          ...(isHeading ? { level: levelFor(line.size) } : {}),
          text: clampText(line.text),
          source: src.pdf(pageIndex + 1),
        };
        textBlocks.push(block);

        if (isHeading) {
          openParagraph = null;
          openLine = null;
        } else {
          openParagraph = block;
          openLine = line;
        }
      }
    }

    const info = meta?.info || {};

    return {
      metadata: {
        pageCount: totalPages,
        title: typeof info.Title === 'string' ? info.Title : '',
        author: typeof info.Author === 'string' ? info.Author : '',
        producer: typeof info.Producer === 'string' ? info.Producer : '',
        pdfVersion: info.PDFFormatVersion || '',
        bodyFontSize: bodySize,
        headingFontSizes: headingSizes,
      },
      textBlocks,
      sections: sectionsFromHeadings(textBlocks),
      tables: [],
      images: [],
      sheets: [],
    };
  },
};
