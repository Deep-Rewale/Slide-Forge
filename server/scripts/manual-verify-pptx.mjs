/**
 * Manual PPTX verification — Phase 4.
 *
 * Builds ten example presentations through the real renderer, then opens
 * every package the way Office-compatible tooling does: ZIP structure, XML
 * well-formedness (fast-xml-parser), required parts, slide/notes/chart/table
 * counts, footers, fonts, embedded workbooks and leak scans. Each deck is
 * written to `server/test/output/` so it can be opened by hand when an Office
 * GUI is available.
 *
 * Limitation: this environment has no PowerPoint/LibreOffice GUI, so visual
 * fidelity is asserted structurally (editable text runs, native <a:tbl>
 * tables, c:*Chart parts with embedded .xlsx workbooks, notesSlides) rather
 * than by rendering pixels.
 *
 * Usage: npm run verify:pptx   (from server/)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { renderPresentation } from '../src/services/presentation/pptx/pptxRenderer.js';
import { validateGeneratedPptx } from '../src/services/presentation/pptx/pptxValidation.js';
import { GENERATION_WARNING_CODES } from '../src/config/constants.js';
import * as fixtures from '../test/phase4-fixtures.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.SLIDEFORGE_PPTX_OUTPUT_DIR
  ? path.resolve(process.env.SLIDEFORGE_PPTX_OUTPUT_DIR) : path.join(here, '..', 'test', 'output');
const fixtureDir = path.join(here, '..', 'test', 'fixtures');

const parser = new XMLParser({ ignoreAttributes: false, allowBooleanAttributes: true });

let checks = 0;
let failures = 0;
const deckReports = [];

function assert(condition, message) {
  checks += 1;
  if (!condition) {
    failures += 1;
    console.error(`    ✗ ${message}`);
  }
  return condition;
}

/** Load every XML part and parse it — malformed XML throws here. */
async function parseXmlParts(zip) {
  const names = Object.keys(zip.files).filter((name) => /\.(xml|rels)$/.test(name));
  const parsed = new Map();
  for (const name of names) {
    const xml = await zip.file(name).async('string');
    parsed.set(name, { xml, tree: parser.parse(xml) });
  }
  return parsed;
}

/**
 * Render one deck, validate it, inspect the package, and write it to
 * `server/test/output/<fileName>`.
 */
async function buildDeck({ fileName, title, plan, sourceDocuments, theme, expect = {} }) {
  console.log(`\n▸ ${fileName}`);
  const result = await renderPresentation({ presentationPlan: plan, sourceDocuments, theme });

  // 1. Renderer contract.
  assert(result.slideCount === plan.slides.length, `slideCount ${result.slideCount} !== ${plan.slides.length}`);
  assert(result.buffer.length > 5_000, 'buffer suspiciously small');
  assert(
    result.warnings.every((warning) => GENERATION_WARNING_CODES.includes(warning.code)),
    `unknown warning code in ${JSON.stringify(result.warnings.map((warning) => warning.code))}`,
  );

  // 2. Post-generation validation (ZIP + required parts + counts + leaks).
  const validation = await validateGeneratedPptx(result.buffer, {
    expectedSlideCount: result.slideCount,
    expectNotes: result.notesCount > 0,
    expectedTitle: plan.title,
  });
  assert(validation.ok, `validation failed: ${validation.errors.join('; ')}`);

  // 3. Write to disk, then re-open the file bytes (download round-trip).
  await fs.mkdir(outputDir, { recursive: true });
  const filePath = path.join(outputDir, fileName);
  await fs.writeFile(filePath, result.buffer);
  const onDisk = await fs.readFile(filePath);
  assert(onDisk.equals(result.buffer), 'bytes on disk differ from rendered buffer');

  const zip = await JSZip.loadAsync(onDisk);
  const parts = await parseXmlParts(zip); // every XML part must be well-formed

  // 4. Structural expectations.
  const slideNames = [...parts.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  assert(slideNames.length === result.slideCount, `zip has ${slideNames.length} slides, expected ${result.slideCount}`);

  const presentationTree = parts.get('ppt/presentation.xml')?.tree;
  const sldIds = presentationTree?.['p:presentation']?.['p:sldIdLst']?.['p:sldId'];
  assert((Array.isArray(sldIds) ? sldIds.length : sldIds ? 1 : 0) === result.slideCount, 'presentation.xml slide list mismatch');

  const notesNames = [...parts.keys()].filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(name));
  assert(notesNames.length === result.notesCount, `notes ${notesNames.length} !== renderer notesCount ${result.notesCount}`);

  // 5. Editability probes: real text runs, native tables, chart parts.
  const slideXml = slideNames.map((name) => parts.get(name).xml).join('\n');
  const textRuns = (slideXml.match(/<a:t>[^<]+<\/a:t>/g) || []).length;
  assert(textRuns >= result.slideCount, `only ${textRuns} text runs across ${result.slideCount} slides`);
  if (expect.table) assert(slideXml.includes('<a:tbl>'), 'expected a native table');
  if (expect.chart) {
    const chartNames = [...parts.keys()].filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name));
    assert(chartNames.length >= 1, 'expected at least one chart part');
    for (const chartName of chartNames) {
      assert(/<c:(bar|line|pie|doughnut|area|scatter)Chart>/.test(parts.get(chartName).xml), `${chartName} is not a native chart type`);
    }
    const workbooks = Object.keys(zip.files).filter((name) => name.startsWith('ppt/embeddings/') && !name.endsWith('/'));
    assert(workbooks.length >= chartNames.length, 'every chart needs an embedded workbook');
    const linkedCharts = new Set();
    for (const slideName of slideNames) {
      const relsName = `ppt/slides/_rels/${path.posix.basename(slideName)}.rels`;
      const entries = parts.get(relsName)?.tree?.Relationships?.Relationship;
      for (const entry of [entries ?? []].flat()) {
        if (!entry['@_Type']?.endsWith('/chart')) continue;
        const href = entry['@_Target'];
        const target = href.startsWith('/') ? href.slice(1) : path.posix.join(path.posix.dirname(slideName), href);
        linkedCharts.add(target);
      }
    }
    assert(chartNames.every((name) => linkedCharts.has(name)), 'chart is missing a slide relationship');
  }
  if (expect.image) {
    const media = Object.keys(zip.files).filter((name) => name.startsWith('ppt/media/') && !name.endsWith('/'));
    assert(media.length >= 1, 'expected embedded media');
  }
  if (expect.footer) assert(/\bSources?: /.test(slideXml.replace(/<[^>]+>/g, ' ')), 'expected a source footer');
  if (expect.font) {
    assert(slideXml.includes(expect.font), `expected font ${expect.font}`);
    assert(!slideXml.includes('Papyrus') && !slideXml.includes('Comic Sans'), 'unsafe font leaked into deck');
  }
  if (expect.warningCodes?.length) {
    for (const code of expect.warningCodes) {
      assert(result.warnings.some((warning) => warning.code === code), `expected warning ${code}`);
    }
  }

  // 6. Leak scan over the whole package.
  const allXml = [...parts.values()].map((entry) => entry.xml).join('\n');
  assert(!/[A-Za-z]:\\(Users|Windows|Temp)/.test(allXml), 'filesystem path leaked into package');
  assert(!allXml.includes('storage/'), 'storage key leaked into package');
  assert(!/sk-[A-Za-z0-9]{10}/.test(allXml), 'API key leaked into package');

  const report = {
    fileName,
    slides: result.slideCount,
    notes: result.notesCount,
    charts: validation.info.charts,
    tables: result.meta.tables.length,
    media: validation.info.media,
    warnings: result.warnings.map((warning) => warning.code),
    size: result.buffer.length,
    bytes: result.buffer,
  };
  deckReports.push(report);
  console.log(
    `    ✓ ${report.slides} slides · ${report.notes} notes · ${report.charts} charts · ` +
      `${report.tables} tables · ${report.media} media · ${(report.size / 1024).toFixed(0)} KB` +
      (report.warnings.length ? ` · warnings: ${[...new Set(report.warnings)].join(', ')}` : ''),
  );
  return report;
}

// --- The ten example decks ---------------------------------------------------

const png = await fs.readFile(path.join(fixtureDir, 'sample.png'));
const pngBase64 = png.toString('base64');
const numericDocs = fixtures.numericSourceDocuments();
const textDocs = fixtures.textOnlySourceDocuments();

// 1. Every one of the 15 plan slide types, professional theme.
await buildDeck({
  fileName: '01-all-slide-types-professional.pptx',
  title: 'Quarterly Business Review',
  plan: fixtures.allTypesPlan(),
  sourceDocuments: numericDocs,
  theme: 'professional',
  expect: { table: true, chart: true, footer: true, warningCodes: ['MISSING_IMAGE'] },
});

// 2. Minimal theme, text-driven narrative with enriched source references.
{
  const refs = [
    fixtures.ref(fixtures.FILE_IDS.doc, 'notes.docx', 'docx:p2', 'Paragraph 2', { format: 'docx', paragraphIndex: 2 }),
    fixtures.ref(fixtures.FILE_IDS.csv, 'regional.csv', 'csv:r2', 'Row 2', { format: 'csv', row: 2 }),
  ];
  const slide = (slideNumber, type, title, keyPoints, extra = {}) => ({
    slideNumber,
    type,
    title,
    subtitle: '',
    keyPoints,
    bodyContent: '',
    visualRecommendation: '',
    chartRecommendation: null,
    tableRecommendation: null,
    sourceReferences: slideNumber % 2 === 0 ? refs : [],
    speakerNotes: `Speaker notes for slide ${slideNumber}.`,
    ...extra,
  });
  const plan = fixtures.basePlan(
    [
      slide(1, 'title', 'Operating Review', [], { subtitle: 'Minimal theme, text only' }),
      slide(2, 'agenda', 'Agenda', ['Results', 'Risks', 'Decisions']),
      slide(3, 'section', 'Part One', [], { subtitle: 'Results' }),
      slide(4, 'executive-summary', 'Executive summary', ['Revenue +12%', 'Churn 3.1%', 'Pipeline 3.2x']),
      slide(5, 'comparison', 'North vs South', ['North +14%', 'North churn 3.0%', 'South +2%', 'South churn 4.4%']),
      slide(6, 'metric', 'Key metrics', ['12% growth', '3.1% churn', '94% CSAT']),
      slide(7, 'timeline', 'Roadmap', ['July kickoff', 'August beta', 'September GA']),
      slide(8, 'process', 'How we plan', ['Collect', 'Draft', 'Review', 'Publish']),
      slide(9, 'quote', 'From the floor', ['"The model is working." — COO']),
      slide(10, 'conclusion', 'Conclusion', ['Stay the course', 'Fix the south']),
    ],
    { title: 'Operating Review — Minimal', estimatedSlideCount: 10 },
  );
  await buildDeck({
    fileName: '02-minimal-narrative.pptx',
    title: plan.title,
    plan,
    sourceDocuments: textDocs,
    theme: 'minimal',
    expect: { footer: true, font: 'Arial' },
  });
}

// 3. Dark theme with the full chart matrix in one deck.
{
  const chartSlide = (slideNumber, chartType) => ({
    slideNumber,
    type: 'chart',
    title: `${chartType} view of revenue`,
    subtitle: '',
    keyPoints: ['Derived from the source workbook only'],
    bodyContent: '',
    visualRecommendation: '',
    chartRecommendation: { chartType, description: `Revenue by region as ${chartType}` },
    tableRecommendation: null,
    sourceReferences: [
      fixtures.ref(fixtures.FILE_IDS.sheet, 'regional.xlsx', 'xlsx:Revenue!B2', 'Sheet "Revenue" · B2', {
        format: 'xlsx',
        sheet: 'Revenue',
        cell: 'B2',
      }),
    ],
    speakerNotes: `Talk through the ${chartType} chart.`,
  });
  const plan = fixtures.basePlan(
    [
      {
        slideNumber: 1,
        type: 'title',
        title: 'Chart Atlas',
        subtitle: 'Dark theme',
        keyPoints: [],
        bodyContent: '',
        visualRecommendation: '',
        chartRecommendation: null,
        tableRecommendation: null,
        sourceReferences: [],
        speakerNotes: 'Open the deck.',
      },
      chartSlide(2, 'bar'),
      chartSlide(3, 'line'),
      chartSlide(4, 'pie'),
      chartSlide(5, 'area'),
      chartSlide(6, 'scatter'),
      {
        slideNumber: 7,
        type: 'conclusion',
        title: 'Conclusion',
        subtitle: '',
        keyPoints: ['Every chart is an editable PowerPoint chart'],
        bodyContent: '',
        visualRecommendation: '',
        chartRecommendation: null,
        tableRecommendation: null,
        sourceReferences: [],
        speakerNotes: 'Wrap up.',
      },
    ],
    { title: 'Chart Atlas — Dark', estimatedSlideCount: 7 },
  );
  await buildDeck({
    fileName: '03-dark-chart-matrix.pptx',
    title: plan.title,
    plan,
    sourceDocuments: numericDocs,
    theme: 'dark',
    expect: { chart: true, footer: true, warningCodes: [] },
  });
}

// 4. Oversized table: summarized + split, never unreadable.
await buildDeck({
  fileName: '04-table-overflow.pptx',
  title: 'Quarterly detail',
  plan: fixtures.tablePlan(),
  sourceDocuments: fixtures.bigTableSourceDocuments({ rows: 30, columns: 12 }),
  theme: 'professional',
  expect: { table: true, footer: true, warningCodes: ['TABLE_TRUNCATED', 'TABLE_SPLIT'] },
});

// 5. Image slide with a real extracted PNG.
await buildDeck({
  fileName: '05-image-and-text.pptx',
  title: 'Weekly review dashboard',
  plan: fixtures.imagePlan(),
  sourceDocuments: fixtures.imageSourceDocuments(pngBase64),
  theme: 'professional',
  expect: { image: true, footer: true },
});

// 6. Long content: the fitting engine shrinks and clamps.
await buildDeck({
  fileName: '06-long-content-fitting.pptx',
  title: 'Everything that happened this quarter',
  plan: fixtures.longContentPlan(),
  sourceDocuments: [],
  theme: 'minimal',
  expect: { warningCodes: ['CONTENT_REDUCED', 'TEXT_OVERFLOW'] },
});

// 7. Missing data: warnings, never fabricated values.
await buildDeck({
  fileName: '07-missing-data-fallbacks.pptx',
  title: 'Quarterly detail',
  plan: fixtures.chartPlan('bar'),
  sourceDocuments: fixtures.textOnlySourceDocuments(),
  theme: 'dark',
  expect: { warningCodes: ['MISSING_CHART_DATA'] },
});

// 8. Unsafe fonts → Arial fallback with a FONT_FALLBACK warning.
await buildDeck({
  fileName: '08-font-fallback.pptx',
  title: 'Custom brand theme',
  plan: fixtures.longContentPlan(),
  sourceDocuments: [],
  theme: fixtures.unsafeFontTheme(),
  expect: { font: 'Arial', warningCodes: ['FONT_FALLBACK'] },
});

// 9. Determinism: identical inputs produce identical package sizes.
{
  const plan = fixtures.allTypesPlan();
  const [a, b] = await Promise.all([
    renderPresentation({ presentationPlan: plan, sourceDocuments: numericDocs, theme: 'professional' }),
    renderPresentation({ presentationPlan: plan, sourceDocuments: numericDocs, theme: 'professional' }),
  ]);
  console.log('\n▸ 09-determinism (rendered twice, not saved twice)');
  assert(JSON.stringify(a.warnings) === JSON.stringify(b.warnings), 'warnings differ between runs');
  assert(a.buffer.length === b.buffer.length, `sizes differ: ${a.buffer.length} vs ${b.buffer.length}`);
  assert(a.slideCount === b.slideCount, 'slide counts differ');
  console.log(`    ✓ identical warnings, slide counts and ${a.buffer.length}-byte packages`);
  deckReports.push({
    fileName: '09-determinism (in-memory)',
    slides: a.slideCount,
    notes: a.notesCount,
    charts: 0,
    tables: 0,
    media: 0,
    warnings: a.warnings.map((warning) => warning.code),
    size: a.buffer.length,
  });
}

// 10. Speaker-notes deck: notes exist for every slide and never touch the canvas.
{
  const notes = Array.from({ length: 6 }, (_, index) => `Unique speaker note number ${index + 1} for the presenter.`);
  const plan = fixtures.basePlan(
    notes.map((note, index) => ({
      slideNumber: index + 1,
      type: index === 0 ? 'title' : index === notes.length - 1 ? 'conclusion' : 'text',
      title: `Notes slide ${index + 1}`,
      subtitle: index === 0 ? 'Six notes, six slides' : '',
      keyPoints: ['A point the audience sees', 'Another visible point'],
      bodyContent: '',
      visualRecommendation: '',
      chartRecommendation: null,
      tableRecommendation: null,
      sourceReferences: [],
      speakerNotes: note,
    })),
    { title: 'Speaker Notes Deck', estimatedSlideCount: 6 },
  );
  const report = await buildDeck({
    fileName: '10-speaker-notes.pptx',
    title: plan.title,
    plan,
    sourceDocuments: [],
    theme: 'professional',
    expect: {},
  });
  const zip = await JSZip.loadAsync(report.bytes);
  const notesXml = (
    await Promise.all(
      Object.keys(zip.files)
        .filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(name))
        .map((name) => zip.file(name).async('string')),
    )
  ).join('\n');
  assert(notes.every((note) => notesXml.includes(note)), 'every speaker note must live in the notes part');
  const canvas = (
    await Promise.all(
      Object.keys(zip.files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
        .map((name) => zip.file(name).async('string')),
    )
  ).join('\n');
  assert(!canvas.includes('Unique speaker note'), 'speaker notes must never render on the slide canvas');
}

// --- Summary ------------------------------------------------------------------

console.log('\n─── Summary ───────────────────────────────────────────────────────────');
for (const report of deckReports) {
  console.log(
    `  ${report.fileName.padEnd(38)} ${String(report.slides).padStart(2)} slides  ` +
      `${String(report.notes).padStart(2)} notes  ${String(report.charts).padStart(2)} charts  ` +
      `${(report.size / 1024).toFixed(0).padStart(5)} KB`,
  );
}
console.log(`\n${deckReports.filter((report) => !report.fileName.includes('determinism')).length} decks written to ${outputDir}`);
console.log(`${checks - failures}/${checks} inspection checks passed.`);
console.log(
  '\nLimitation: no PowerPoint/LibreOffice GUI is available in this environment, so decks are\n' +
    'verified through OOXML ZIP/XML inspection (editable text runs, native tables, c:*Chart parts,\n' +
    'embedded workbooks, notesSlides, metadata, leak scans) rather than by opening them visually.',
);

process.exit(failures === 0 ? 0 : 1);
