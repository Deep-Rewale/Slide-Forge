/**
 * PowerPoint (.pptx) parser built on jszip + fast-xml-parser.
 *
 * Slide XML is parsed with `preserveOrder` on purpose: shape order defines
 * `elementIndex`, and the source reference for .pptx content is
 * slide + elementIndex. A grouped parse would reorder shapes that alternate
 * between element types and quietly corrupt those references.
 *
 * Extracts: paragraph text (with bullet flags), tables, pictures (mapped
 * through the slide's relationship file to their media entry), and one
 * section per slide.
 */
import fsp from 'node:fs/promises';
import { posix } from 'node:path';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { EXTRACTION_LIMITS } from '../../config/constants.js';
import { src } from '../sourceReferenceService.js';
import { cleanText, clampText } from './helpers.js';
import { IMAGE_POLICY } from '../visualAssets/policy.js';

const orderedParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  preserveOrder: true,
});

const plainParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
});

/** Shape-like elements that consume an element index. */
const CONTENT_TAGS = new Set(['p:sp', 'p:pic', 'p:graphicFrame', 'p:grpSp', 'p:cxnSp']);

const MEDIA_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
  svg: 'image/svg+xml',
  emf: 'image/emf',
  wmf: 'image/wmf',
};

/** Tag name of a preserveOrder element node (attributes live under `:@`). */
function tagOf(element) {
  if (!element || typeof element !== 'object') return '';
  return Object.keys(element).find((key) => key !== ':@') || '';
}

/** Children array of a preserveOrder element node. */
function innerOf(element) {
  const tag = tagOf(element);
  return tag && Array.isArray(element[tag]) ? element[tag] : [];
}

/** Attribute value from a preserveOrder element node. */
function attrOf(element, name) {
  return element?.[':@']?.[`@_${name}`];
}

/** All children with the given tag, as their own element nodes. */
function childrenOf(children, tag) {
  if (!Array.isArray(children)) return [];
  return children.filter((child) => tagOf(child) === tag);
}

/** First child element with the given tag. */
function childOf(children, tag) {
  return childrenOf(children, tag)[0] || null;
}

/** Concatenated text of a preserveOrder subtree. */
function textOf(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object') {
    if (Object.prototype.hasOwnProperty.call(node, '#text')) return String(node['#text']);
    let out = '';
    for (const key of Object.keys(node)) {
      if (key === ':@') continue;
      out += textOf(node[key]);
    }
    return out;
  }
  return '';
}

/** Read one `a:p` paragraph: its text and whether it is bulleted. */
function readParagraph(paragraph) {
  let text = '';
  let bulleted = false;

  for (const child of innerOf(paragraph)) {
    const tag = tagOf(child);
    if (tag === 'a:r' || tag === 'a:fld') {
      text += textOf(childOf(innerOf(child), 'a:t'));
    } else if (tag === 'a:br') {
      text += '\n';
    } else if (tag === 'a:pPr') {
      bulleted = Boolean(childOf(innerOf(child), 'a:buChar') || childOf(innerOf(child), 'a:buAutoNum'));
    }
  }

  return { text, bulleted };
}

/** All `a:p` paragraphs under a txBody-like children array. */
function readParagraphs(container) {
  return childrenOf(container, 'a:p').map(readParagraph);
}

/** Table rows from an `a:tbl` element node. */
function readTable(tableNode) {
  const rows = [];
  for (const rowNode of childrenOf(innerOf(tableNode), 'a:tr')) {
    const cells = [];
    for (const cellNode of childrenOf(innerOf(rowNode), 'a:tc')) {
      const txBody = childOf(innerOf(cellNode), 'a:txBody') || childOf(innerOf(cellNode), 'p:txBody');
      const paragraphs = txBody ? readParagraphs(innerOf(txBody)) : [];
      cells.push(clampText(cleanText(paragraphs.map((p) => p.text).join(' ')), 500));
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

/** Parse an Office part's relationship file without following targets. */
async function readRelationships(zip, part) {
  const entry = zip.file(part);
  if (!entry) return new Map();

  const parsed = plainParser.parse(await entry.async('string'));
  const relationships = parsed?.Relationships?.Relationship;
  const list = Array.isArray(relationships) ? relationships : relationships ? [relationships] : [];

  return new Map(
    list
      .filter((relationship) => relationship && relationship['@_Id'])
      .map((relationship) => [relationship['@_Id'], relationship]),
  );
}

async function slideOrdinals(zip) {
  const part = zip.file('ppt/presentation.xml');
  if (!part) return new Map();
  const document = plainParser.parse(await part.async('string'));
  const listed = document['p:presentation']?.['p:sldIdLst']?.['p:sldId'];
  const slides = Array.isArray(listed) ? listed : listed ? [listed] : [];
  const rels = await readRelationships(zip, 'ppt/_rels/presentation.xml.rels');
  return new Map(slides.flatMap((entry, index) => {
    const relationship = rels.get(entry['@_r:id']);
    const target = relationship?.['@_Target'];
    const match = !relationship?.['@_TargetMode'] && /^\/?(?:ppt\/)?slides\/slide(\d+)\.xml$/.exec(target ?? '');
    return match ? [[Number(match[1]), index + 1]] : [];
  }));
}

function mediaContentType(target) {
  const extension = String(target || '')
    .split('.')
    .pop()
    ?.toLowerCase();
  return MEDIA_TYPES[extension] || 'application/octet-stream';
}

export default {
  id: 'pptx',

  async parse({ filePath, fileName, pictures }) {
    const zip = await JSZip.loadAsync(await fsp.readFile(filePath));
    const ordinals = pictures ? await slideOrdinals(zip) : new Map();

    const slideNumbers = Object.keys(zip.files)
      .map((name) => {
        const match = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
        return match ? Number(match[1]) : 0;
      })
      .filter((number) => number > 0)
      .sort((a, b) => a - b);

    const textBlocks = [];
    const tables = [];
    const images = [];
    const sections = [];
    let truncated = false;

    for (const slideNumber of slideNumbers) {
      if (textBlocks.length >= EXTRACTION_LIMITS.maxTextBlocks) {
        truncated = true;
        break;
      }

      const entry = zip.file(`ppt/slides/slide${slideNumber}.xml`);
      if (!entry) continue;

      const parsed = orderedParser.parse(await entry.async('string'));
      const slideNode = parsed.find((node) => tagOf(node) === 'p:sld');
      if (!slideNode) continue;

      const slideChildren = innerOf(slideNode);
      const cSld = childOf(slideChildren, 'p:cSld');
      const spTree = cSld ? childOf(innerOf(cSld), 'p:spTree') : null;
      if (!spTree) continue;

      const relationships = await readRelationships(zip, `ppt/slides/_rels/slide${slideNumber}.xml.rels`);
      const slideBlocks = [];
      const embedded = [];
      let elementIndex = 0;

      const visitShapeTree = (children) => {
        for (const element of children) {
          const tag = tagOf(element);
          if (!CONTENT_TAGS.has(tag)) continue;

          const currentIndex = elementIndex;
          elementIndex += 1;

          if (tag === 'p:grpSp') {
            visitShapeTree(innerOf(element));
            continue;
          }

          if (tag === 'p:pic') {
            if (images.length >= EXTRACTION_LIMITS.maxImages) {
              truncated = true;
              continue;
            }
            const nvPicPr = childOf(innerOf(element), 'p:nvPicPr');
            const cNvPr = nvPicPr ? childOf(innerOf(nvPicPr), 'p:cNvPr') : null;
            const blipFill = childOf(innerOf(element), 'p:blipFill');
            const blip = blipFill ? childOf(innerOf(blipFill), 'a:blip') : null;
            const relationshipId = blip ? attrOf(blip, 'r:embed') : null;
            const relationship = relationships.get(relationshipId);
            const target = relationship?.['@_Target'];
            const contentType = target ? mediaContentType(target) : '';
            if (pictures && target && !relationship['@_TargetMode'] && relationship['@_Type']?.endsWith('/image')
              && embedded.length < IMAGE_POLICY.attempts) {
              const path = target.startsWith('/') ? target.slice(1) : posix.normalize(posix.join('ppt/slides', target));
              if (/^ppt\/media\/[A-Za-z0-9_.-]+$/.test(path)) embedded.push({
                part: path, contentType, locator: { kind: 'pptx', slide: ordinals.get(slideNumber) ?? slideNumber,
                  partSlide: slideNumber, elementIndex: currentIndex },
                alt: clampText(cleanText(attrOf(cNvPr, 'descr') || ''), 200),
              });
            }

            images.push({
              name: cNvPr ? String(attrOf(cNvPr, 'name') || '') : '',
              contentType,
              source: src.pptx(slideNumber, currentIndex),
            });
            continue;
          }

          if (tag === 'p:graphicFrame') {
            const graphic = childOf(innerOf(element), 'a:graphic');
            const graphicData = graphic ? childOf(innerOf(graphic), 'a:graphicData') : null;
            const tableNode = graphicData ? childOf(innerOf(graphicData), 'a:tbl') : null;
            if (!tableNode) continue; // charts and other frames: skipped

            if (tables.length >= EXTRACTION_LIMITS.maxTables) {
              truncated = true;
              continue;
            }

            const rows = readTable(tableNode);
            if (rows.length === 0) continue;

            let columnCount = 0;
            for (const row of rows) if (row.length > columnCount) columnCount = row.length;
            columnCount = Math.min(columnCount, EXTRACTION_LIMITS.maxTableCols);

            tables.push({
              name: `${fileName} · slide ${slideNumber}`,
              header: rows[0].slice(0, columnCount),
              rows: rows.slice(1, EXTRACTION_LIMITS.maxTableRows + 1).map((row) =>
                Array.from({ length: columnCount }, (_, col) => row[col] ?? ''),
              ),
              rowCount: rows.length,
              columnCount,
              source: src.pptx(slideNumber, currentIndex),
            });
            continue;
          }

          // p:sp — extract its paragraphs.
          const txBody = childOf(innerOf(element), 'p:txBody');
          if (!txBody) continue;

          for (const paragraph of readParagraphs(innerOf(txBody))) {
            const text = clampText(cleanText(paragraph.text));
            if (!text) continue;
            if (textBlocks.length >= EXTRACTION_LIMITS.maxTextBlocks) {
              truncated = true;
              break;
            }
            const block = {
              type: paragraph.bulleted ? 'bullet' : 'paragraph',
              text,
              source: src.pptx(slideNumber, currentIndex),
            };
            textBlocks.push(block);
            slideBlocks.push(block);
          }
        }
      };

      visitShapeTree(innerOf(spTree));
      for (const { part, contentType, ...details } of embedded) {
        if (!pictures.room()) break;
        const entry = zip.file(part);
        if (entry && entry._data.uncompressedSize <= IMAGE_POLICY.inputBytes) {
          await pictures.add(await entry.async('nodebuffer'), contentType, details);
        }
      }

      sections.push({
        title: slideBlocks[0]?.text || `Slide ${slideNumber}`,
        level: 1,
        text: clampText(slideBlocks.map((block) => block.text).join(' ')),
        source: src.pptx(slideNumber),
      });
    }

    return {
      metadata: {
        slideCount: slideNumbers.length,
        slideNumbers,
        truncated,
      },
      textBlocks,
      sections,
      tables,
      images,
      sheets: [],
    };
  },
};
