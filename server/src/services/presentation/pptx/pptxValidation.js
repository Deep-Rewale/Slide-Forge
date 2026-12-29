/**
 * Post-generation PPTX validation (Phase 4).
 *
 * A generated file is only ever recorded after it passes these checks —
 * "the write did not throw" is not enough. Validation re-opens the bytes as
 * a ZIP and inspects the OOXML parts the renderer must have produced:
 *
 *   - non-empty, within the configured size ceiling
 *   - valid ZIP archive (JSZip can read it)
 *   - required package parts ([Content_Types].xml, presentation, rels)
 *   - exactly the expected number of slide parts, each well-formed XML
 *   - presentation.xml lists the same number of slides
 *   - notes slides present when the plan carried speaker notes
 *   - document properties carry the plan title (metadata matches the DB)
 *   - no filesystem paths or external relationships leaked into the package
 *
 * Returns a structured report; the caller turns `ok: false` into a failed
 * generation (fatal), never a warning.
 */
import JSZip from 'jszip';
import { posix } from 'node:path';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { checkSlideObjectIds, isSlidePart } from './pptxObjectIds.js';
import { normalizeText, truncate } from './pptxHelpers.js';

const REQUIRED_PARTS = [
  '[Content_Types].xml',
  '_rels/.rels',
  'ppt/presentation.xml',
  'ppt/_rels/presentation.xml.rels',
  'ppt/slides/slide1.xml',
  'docProps/core.xml',
];

/** Anything that would leak the server's filesystem into the deck. */
const PATH_LEAK_PATTERNS = [
  { name: 'storage path', pattern: /storage[\\\/]/i },
  { name: 'absolute Windows path', pattern: /[A-Za-z]:\\/ },
  { name: 'file:// URL', pattern: /file:\/\//i },
  { name: 'home directory', pattern: /(\/home\/|\/Users\/|C:\\Users\\)/ },
  { name: 'temp directory', pattern: /(\/tmp\/|\\Temp\\)/ },
  { name: 'node_modules path', pattern: /node_modules[\\\/]/ },
];

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
});

function xmlWellFormed(xml, label, errors) {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    errors.push(`${label} is not well-formed XML (${validation.err.msg}).`);
    return false;
  }
  if (!xml.trim().startsWith('<?xml')) {
    errors.push(`${label} is missing its XML declaration.`);
    return false;
  }
  return true;
}

/**
 * Validate generated PPTX bytes.
 *
 * @param {Buffer|Uint8Array} buffer
 * @param {{ expectedSlideCount: number, maxFileSizeBytes?: number,
 *           expectNotes?: boolean, expectedTitle?: string }} expectations
 * @returns {Promise<{ ok: boolean, errors: string[], info: object }>}
 */
export async function validateGeneratedPptx(buffer, expectations = {}) {
  const {
    expectedSlideCount,
    maxFileSizeBytes = 40 * 1024 * 1024,
    expectNotes = false,
    expectedTitle = '',
  } = expectations;

  const errors = [];
  const info = {
    size: buffer?.length ?? 0,
    slideCount: 0,
    notesSlides: 0,
    charts: 0,
    media: 0,
    embeddedWorkbooks: 0,
  };

  if (!buffer || buffer.length === 0) {
    errors.push('The generated file is empty.');
    return { ok: false, errors, info };
  }
  if (buffer.length > maxFileSizeBytes) {
    errors.push(
      `The generated file is ${(buffer.length / (1024 * 1024)).toFixed(1)} MB, above the ${(maxFileSizeBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
    );
    return { ok: false, errors, info };
  }
  if (!(buffer[0] === 0x50 && buffer[1] === 0x4b)) {
    errors.push('The generated file is not a ZIP archive.');
    return { ok: false, errors, info };
  }

  let zip;
  try {
    zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
  } catch (error) {
    errors.push(`The generated file could not be opened as a ZIP archive (${error.message}).`);
    return { ok: false, errors, info };
  }

  const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir);

  for (const part of REQUIRED_PARTS) {
    if (!names.includes(part)) errors.push(`Missing required package part: ${part}.`);
  }

  // Slide parts — count and well-formedness.
  const slideParts = names
    .filter(isSlidePart)
    .sort((a, b) => Number(a.match(/(\d+)/)[1]) - Number(b.match(/(\d+)/)[1]));
  info.slideCount = slideParts.length;

  if (Number.isInteger(expectedSlideCount) && slideParts.length !== expectedSlideCount) {
    errors.push(
      `Expected ${expectedSlideCount} slide(s) but the file contains ${slideParts.length}.`,
    );
  }

  for (const part of slideParts) {
    const xml = await zip.file(part).async('string');
    if (!xmlWellFormed(xml, part, errors)) continue;
    for (const failure of checkSlideObjectIds(xml)) errors.push(`${part}: ${failure}.`);
    if (!xml.includes('<p:sld') || !xml.includes('</p:sld>')) {
      errors.push(`${part} does not contain a p:sld root element.`);
      continue;
    }
  }

  // The presentation part must list the same slides.
  if (names.includes('ppt/presentation.xml')) {
    const presentationXml = await zip.file('ppt/presentation.xml').async('string');
    if (xmlWellFormed(presentationXml, 'ppt/presentation.xml', errors)) {
      const listed = (presentationXml.match(/<p:sldId\b/g) || []).length;
      if (Number.isInteger(expectedSlideCount) && listed !== expectedSlideCount) {
        errors.push(`ppt/presentation.xml lists ${listed} slide(s), expected ${expectedSlideCount}.`);
      }
      if (listed !== slideParts.length) {
        errors.push(
          `ppt/presentation.xml lists ${listed} slide(s) but the package contains ${slideParts.length} slide part(s).`,
        );
      }
    }
  }

  // Speaker notes.
  info.notesSlides = names.filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(name)).length;
  if (expectNotes && info.notesSlides === 0) {
    errors.push('Speaker notes were expected but no notes slide part exists.');
  }
  if (info.notesSlides > 0) {
    for (const name of names.filter((entry) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(entry))) {
      const xml = await zip.file(name).async('string');
      xmlWellFormed(xml, name, errors);
    }
  }

  // Charts and their embedded (editable) workbooks.
  info.charts = names.filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name)).length;
  info.embeddedWorkbooks = names.filter((name) => /^ppt\/embeddings\/.+\.xlsx$/.test(name)).length;
  if (info.embeddedWorkbooks !== info.charts) errors.push('Chart and embedded workbook counts differ.');
  for (const name of names.filter((entry) => /^ppt\/charts\/chart\d+\.xml$/.test(entry))) {
    const xml = await zip.file(name).async('string');
    if (xmlWellFormed(xml, name, errors) && !/<c:(barChart|lineChart|pieChart|doughnutChart|areaChart|scatterChart)>/.test(xml)) {
      errors.push(`${name} contains no recognised chart plot element.`);
    }
  }

  info.media = names.filter((name) => name.startsWith('ppt/media/')).length;

  // Document properties must carry the plan title (metadata ↔ DB match).
  if (expectedTitle && names.includes('docProps/core.xml')) {
    const core = await zip.file('docProps/core.xml').async('string');
    if (xmlWellFormed(core, 'docProps/core.xml', errors)) {
      const title = parser.parse(core)['cp:coreProperties']?.['dc:title'];
      if (title !== truncate(normalizeText(expectedTitle), 200)) {
        errors.push('docProps/core.xml does not carry the presentation title.');
      }
    }
  }

  // Inspect relationship targets as well as the visible document parts.
  for (const name of names.filter((entry) => /\.(xml|rels)$/.test(entry))) {
    const content = await zip.file(name).async('string');
    for (const { name: leakName, pattern } of PATH_LEAK_PATTERNS) {
      if (pattern.test(content)) errors.push(`${name} contains a leaked ${leakName}.`);
    }
    if (!name.endsWith('.rels') || !xmlWellFormed(content, name, errors)) continue;
    const base = name.slice(0, name.lastIndexOf('_rels/'));
    const relationships = parser.parse(content).Relationships?.Relationship;
    for (const relationship of [relationships ?? []].flat()) {
      const target = relationship['@_Target'];
      if (!target || relationship['@_TargetMode'] === 'External') {
        errors.push(`${name} contains a missing or external relationship target.`);
        continue;
      }
      const part = target.startsWith('/') ? target.slice(1) : posix.join(base, target);
      if (!zip.file(part)) errors.push(`${name} points to a missing package part.`);
    }
  }

  return { ok: errors.length === 0, errors, info };
}

export default { validateGeneratedPptx };
