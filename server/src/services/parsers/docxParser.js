/**
 * Word (.docx) parser built on mammoth + node-html-parser.
 *
 * mammoth converts the document to HTML; we then walk that HTML in document
 * order, assigning every block (heading, paragraph, list item, table) a
 * 0-based `paragraphIndex` — the source reference for .docx content.
 *
 * Embedded images are reported with their content type and byte size. Their
 * metadata is carried in the `<img src>` marker produced by our image
 * converter, because that keeps image position and image metadata in sync
 * no matter when mammoth's async converter resolves.
 */
import fsp from 'node:fs/promises';
import mammoth from 'mammoth';
import { parse } from 'node-html-parser';
import { EXTRACTION_LIMITS } from '../../config/constants.js';
import { src } from '../sourceReferenceService.js';
import { cleanText, clampText, sectionsFromHeadings } from './helpers.js';

const HEADING_TAG = /^h[1-6]$/;
const IMAGE_MARKER = 'slideforge:';

function asArray(value) {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

/** Parse the metadata marker back out of an <img src>. */
function readImageMarker(srcValue) {
  if (!srcValue || !srcValue.startsWith(IMAGE_MARKER)) return {};
  const [contentType, size] = srcValue.slice(IMAGE_MARKER.length).split('|');
  return { contentType: contentType || '', size: Number(size) || 0 };
}

function readTable(tableNode) {
  const rows = [];
  for (const rowNode of asArray(tableNode.querySelectorAll('tr'))) {
    const cells = [];
    for (const child of asArray(rowNode.childNodes)) {
      if (child.nodeType !== 1) continue;
      const tag = String(child.tagName || '').toLowerCase();
      if (tag !== 'td' && tag !== 'th') continue;
      cells.push(clampText(cleanText(child.text), 500));
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

export default {
  id: 'docx',

  async parse({ filePath }) {
    const { value: html, messages } = await mammoth.convertToHtml(
      { path: filePath },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          const buffer = await image.read();
          // Metadata rides in the src marker so image position (HTML order)
          // and image details can never drift apart.
          return { src: `${IMAGE_MARKER}${image.contentType}|${buffer.length}` };
        }),
      },
    );

    const root = parse(html);
    const textBlocks = [];
    const tables = [];
    const images = [];
    let paragraphIndex = 0;
    let truncated = false;

    const makeImage = (imgNode, index) => ({
      name: '',
      alt: cleanText(imgNode.getAttribute('alt') || '').slice(0, 200),
      ...readImageMarker(imgNode.getAttribute('src')),
      source: src.docx(index),
    });

    const recordImages = (node, index) => {
      for (const img of asArray(node.querySelectorAll('img'))) {
        if (images.length >= EXTRACTION_LIMITS.maxImages) {
          truncated = true;
          break;
        }
        images.push(makeImage(img, index));
      }
    };

    const walk = (node) => {
      for (const child of asArray(node.childNodes)) {
        if (child.nodeType !== 1) continue;
        const tag = String(child.tagName || '').toLowerCase();

        if (tag === 'table') {
          const index = paragraphIndex++;
          const rows = readTable(child);
          if (rows.length === 0) continue;

          if (tables.length >= EXTRACTION_LIMITS.maxTables) {
            truncated = true;
            continue;
          }

          let columnCount = 0;
          for (const row of rows) if (row.length > columnCount) columnCount = row.length;
          columnCount = Math.min(columnCount, EXTRACTION_LIMITS.maxTableCols);

          tables.push({
            name: `Table ${tables.length + 1}`,
            header: rows[0].slice(0, columnCount),
            rows: rows.slice(1, EXTRACTION_LIMITS.maxTableRows + 1).map((row) =>
              Array.from({ length: columnCount }, (_, col) => row[col] ?? ''),
            ),
            rowCount: rows.length,
            columnCount,
            source: src.docx(index),
          });
          continue;
        }

        if (tag === 'ul' || tag === 'ol') {
          walk(child);
          continue;
        }

        if (HEADING_TAG.test(tag) || tag === 'li' || tag === 'p') {
          const index = paragraphIndex++;
          const text = clampText(cleanText(child.text));

          if (text) {
            if (textBlocks.length >= EXTRACTION_LIMITS.maxTextBlocks) {
              truncated = true;
            } else {
              textBlocks.push({
                type: HEADING_TAG.test(tag) ? 'heading' : tag === 'li' ? 'bullet' : 'paragraph',
                ...(HEADING_TAG.test(tag) ? { level: Number(tag[1]) } : {}),
                text,
                source: src.docx(index),
              });
            }
          }
          recordImages(child, index);
          continue;
        }

        if (tag === 'img') {
          const index = paragraphIndex++;
          if (images.length < EXTRACTION_LIMITS.maxImages) images.push(makeImage(child, index));
          else truncated = true;
          continue;
        }

        walk(child);
      }
    };

    walk(root);

    const warnings = (messages || [])
      .filter((message) => message && message.type === 'warning')
      .slice(0, 10)
      .map((message) => clampText(String(message.message), 200));

    return {
      metadata: {
        blockCount: paragraphIndex,
        imageCount: images.length,
        truncated,
        warnings,
      },
      textBlocks,
      sections: sectionsFromHeadings(textBlocks),
      tables,
      images,
      sheets: [],
    };
  },
};
