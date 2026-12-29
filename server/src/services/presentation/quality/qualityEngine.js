import { GENERATION_LIMITS } from '../../../config/constants.js';
import { presentationQualityReportSchema } from '../../../validators/qualitySchemas.js';
import { normalizeText } from '../pptx/pptxHelpers.js';
import { resolveTheme } from '../pptx/pptxTheme.js';
import { checkChart, checkTable, resolveQualityAssets } from './qualityData.js';
import { sourceRevisionsFor } from './qualityFreshness.js';
import { proposeQualityFix } from './qualityFixEngine.js';
import { checkLayoutConsistency, checkResolvedLayout, checkSlideLayout, measureResolvedElements, measureSlide } from './qualityLayout.js';
import { QUALITY_ANALYSIS_VERSION, QUALITY_CATEGORIES, QUALITY_RULES, QUALITY_SEVERITIES, QUALITY_THRESHOLDS as limits } from './qualityRules.js';
import { resolveDesignSlide } from '../design/resolveSlide.js';
import { ADVANCED_POLICY, PREMIUM_POLICY } from '../design/designRegistry.js';

const TABLE_DEFAULTS = Object.freeze({
  tableRows: GENERATION_LIMITS.maxTableRowsPerSlide,
  tableColumns: GENERATION_LIMITS.maxTableColumnsPerSlide,
});
const wordCount = (text) => text ? text.trim().split(/\s+/u).length : 0;
const signatureText = (text) => normalizeText(text).normalize('NFKC').replace(/\s+/gu, ' ').toLowerCase();
const narrativeTypes = new Set(['text', 'executive-summary', 'comparison', 'chart', 'table', 'metric', 'timeline', 'process']);
const titleOptional = new Set(['image']);
const countKeys = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));

export function qualityAnalysisVersion({ tableRows, tableColumns } = TABLE_DEFAULTS) {
  return tableRows === TABLE_DEFAULTS.tableRows && tableColumns === TABLE_DEFAULTS.tableColumns
    ? QUALITY_ANALYSIS_VERSION : `${QUALITY_ANALYSIS_VERSION}+table.${tableRows}.${tableColumns}`;
}

function checkStructure(slides, add, layoutKey = (index) => slides[index].type) {
  if (!slides.length) return;
  if (slides[0].type !== 'title') add('missing-opening', 1, { firstSlideType: slides[0].type });
  const count = slides.length;
  const last = slides.findLast((slide) => slide.type !== 'appendix');
  const narrativeCount = slides.filter(({ type }) => narrativeTypes.has(type)).length;
  if (count >= limits.narrativeSlides && narrativeCount >= limits.narrativeSlides - 2 && last?.type !== 'conclusion') {
    add('missing-conclusion', null, { slideCount: count, narrativeCount, lastContentType: last?.type ?? null });
  }
  const sections = slides.filter(({ type }) => type === 'section').length;
  if (count >= limits.narrativeSlides && sections / count > limits.sectionShare) add('excessive-sections', null, {
    sectionCount: sections, slideCount: count, thresholdShare: limits.sectionShare,
  });
  for (let start = 0; start < slides.length;) {
    let end = start + 1;
    while (end < slides.length && layoutKey(end) === layoutKey(start)) end += 1;
    if (narrativeTypes.has(slides[start].type) && end - start >= limits.consecutiveSlides) {
      add('repeated-layout', start + 1, {
        layout: layoutKey(start), startSlide: start + 1, endSlide: end, count: end - start, threshold: limits.consecutiveSlides,
      });
    }
    start = end;
  }
}

function contentKey(slide, plan, asset) {
  const { type, title, keyPoints, bodyContent } = slide;
  const subtitle = slide.subtitle || (type === 'title' ? plan.subtitle : '');
  let visual = null;
  if (type === 'chart' && asset.preview) {
    const { title: chartTitle, categories, series, xValues } = asset.preview;
    visual = [asset.type, chartTitle, categories, series?.map(({ name, values }) => [name, values]), xValues];
  } else if ((type === 'table' || type === 'appendix') && asset.preview) {
    visual = [asset.preview.header, asset.preview.rows];
  }
  const material = slide.design?.policy === ADVANCED_POLICY && slide.design.material;
  const blocks = material?.blocks?.map(({ role, label, text }) => [role, signatureText(label), signatureText(text)]);
  const metrics = material?.metrics?.map(({ id: _id, ...metric }) => metric);
  if (type === 'image' && !asset.pictures?.length
    || (!subtitle && !bodyContent && !keyPoints.length && !visual && !blocks && !metrics && !asset.pictures?.length)) return null;
  return JSON.stringify([type, [title, subtitle, bodyContent, ...keyPoints].map(signatureText), visual,
     ...(material ? [blocks, metrics] : []), ...(asset.pictures?.length ? [asset.pictures] : [])]);
}

function checkContent(slide, elements, asset, number, add) {
  // Layout entries include automatic decorations and metadata. Those alone do not make a slide substantive.
  const hasCopy = elements.some(({ kind, value }) => ['title', 'subtitle', 'bodyContent', 'keyPoints', 'metric', 'step', 'item-copy'].includes(kind)
    && (Array.isArray(value) ? value.some(Boolean) : Boolean(value)));
  const hasData = slide.type === 'chart' ? asset.preview?.series?.some(({ values }) => values?.some(Number.isFinite))
    : slide.type === 'table' || slide.type === 'appendix' ? asset.preview?.rows?.some((row) => row.some((cell) => normalizeText(cell)))
      : slide.type === 'image' && Boolean(asset.preview);
  if (!hasCopy && !hasData) add('empty-slide', number, { textPresent: false, visualDataPresent: false, layout: slide.type });
  if (!slide.title && !titleOptional.has(slide.type)) add('missing-title', number, { layout: slide.type });
  const points = slide.keyPoints;
  if (points.length > limits.bullets) add('excessive-bullets', number, { bulletCount: points.length, threshold: limits.bullets });
  const lengths = points.map(wordCount);
  const long = lengths.flatMap((length, index) => length > limits.bulletWords ? [index + 1] : []);
  if (long.length) add('long-bullet', number, {
    bulletIndices: long.slice(0, 60), longestWords: Math.max(...lengths), threshold: limits.bulletWords,
  });
  const structuredWords = (slide.design?.material?.blocks ?? []).reduce((sum, { label, text }) =>
    sum + wordCount(label) + wordCount(text), 0);
  const words = wordCount(slide.title) + wordCount(slide.subtitle) + wordCount(slide.bodyContent)
    + lengths.reduce((a, b) => a + b, 0) + structuredWords;
  if (words > limits.slideWords) add('excessive-text', number, { wordCount: words, threshold: limits.slideWords });
  const seen = new Set();
  const repeats = [];
  points.forEach((point, index) => {
    const key = signatureText(point);
    if (seen.has(key)) repeats.push(index + 1);
    seen.add(key);
  });
  if (repeats.length) add('repeated-bullets', number, { bulletIndices: repeats.slice(0, 60), duplicateCount: repeats.length });
}

/** Uncapped checks are also used to validate proposed changes before saving. */
export function measurePresentationQuality({
  plan, visualStyle, sourceFiles = [], sourceDocuments = [], renderLimits = TABLE_DEFAULTS, visualAssets,
}, { assessFixes = false } = {}) {
  const slides = plan.slides.map((slide) => ({
    ...slide,
    title: normalizeText(slide.title), subtitle: normalizeText(slide.subtitle), bodyContent: normalizeText(slide.bodyContent),
    keyPoints: (slide.keyPoints ?? []).map(normalizeText).filter(Boolean),
    sourceReferences: slide.sourceReferences ?? [],
  }));
  const sourcesById = new Map(sourceDocuments.map((document) => [String(document.file), document]));
  const documents = [...new Set(sourceFiles.map(String))].map((id) => sourcesById.get(id)).filter(Boolean);
  const assets = resolveQualityAssets(slides, documents);
  const theme = resolveTheme(visualStyle);
  const findings = [];
  const ordinals = new Map();
  const summary = { slideCount: slides.length, total: 0, omitted: 0, severityCounts: countKeys(QUALITY_SEVERITIES), categoryCounts: countKeys(QUALITY_CATEGORIES) };
  function add(issueType, slideNumber, evidence) {
    const [category, severity, title, description, recommendation] = QUALITY_RULES[issueType];
    const location = `${issueType}:${slideNumber ?? 'deck'}`;
    const occurrence = (ordinals.get(location) ?? 0) + 1;
    ordinals.set(location, occurrence);
    findings.push({ id: `${location}:${occurrence}`, severity, category, issueType, slideNumber, title, description, recommendation, autoFixable: false, evidence });
    summary.severityCounts[severity] += 1;
    summary.categoryCounts[category] += 1;
  }
  const fingerprints = new Map();
  const pictureUses = new Map();
  const measurements = slides.map((slide, index) => {
    const slideNumber = index + 1;
    const scene = resolveDesignSlide(plan.slides[index], plan, { visualAssets });
    for (const { asset, continuity } of scene?.elements ?? []) if (asset?.ref) {
      const use = pictureUses.get(asset.checksum) ?? { slides: new Set(), continuity: new Set() };
      use.slides.add(slideNumber);
      use.continuity.add(continuity);
      pictureUses.set(asset.checksum, use);
    }
    const advanced = scene?.policy === ADVANCED_POLICY;
    const premium = advanced || scene?.policy === PREMIUM_POLICY;
    const nativeTable = premium && scene.elements.find(({ kind }) => kind === 'table');
    const nativeChart = premium && scene.elements.find(({ kind }) => kind === 'chart');
    const asset = scene
      ? { preview: slide.chartData ?? nativeTable?.data ?? scene.elements.find(({ kind }) => kind === 'image')?.asset,
         type: nativeChart?.chartType ?? assets[index].type,
         ...(slide.design?.pictures && { pictures: scene.elements.filter(({ asset }) => asset?.ref)
           .map(({ slot, asset, source }) => [slot, asset.checksum, source, asset.placement.continuity ?? null]) }) }
      : assets[index];
    const elements = scene ? measureResolvedElements(scene) : measureSlide(slide, plan, theme, asset.preview);
    const defaultBody = slide.type === 'text' && slide.textPlacement?.bodyContent
      ? measureSlide({ ...slide, textPlacement: undefined }, plan, theme, asset.preview).find(({ kind }) => kind === 'bodyContent')?.rect
      : null;
    const measurement = { slide, slideNumber, elements, defaultBody, wordCount: wordCount(slide.bodyContent), scene };
    checkContent(slide, elements, asset, slideNumber, add);
    if (scene) checkResolvedLayout(scene, elements, slideNumber, add);
    else checkSlideLayout(measurement, (rule, number, evidence) => {
      add(rule, number, evidence);
      if (assessFixes && rule === 'element-overlap') {
        const finding = findings.at(-1);
        finding.autoFixable = Boolean(proposeQualityFix({ finding, slide: plan.slides[index], plan, theme, elements }));
      }
    });
    const fingerprint = contentKey(slide, plan, asset);
    if (fingerprint) {
      if (fingerprints.has(fingerprint)) add('duplicate-slide', slideNumber, { matchesSlide: fingerprints.get(fingerprint) });
      else fingerprints.set(fingerprint, slideNumber);
    }
    if (slide.type === 'chart' && (!scene || slide.chartData || asset.preview && !slide.design?.visualization)) {
      checkChart(asset, slideNumber, add);
    }
    if (premium && nativeTable) {
      checkTable(nativeTable.data, null, slideNumber, renderLimits, add);
      const headerIndices = nativeTable.data.header.flatMap((cell, column) => cell.trim() ? [] : [column + 1]);
      if (headerIndices.length) add('missing-table-headers', slideNumber, { columnCount: nativeTable.data.header.length, headerIndices });
    } else if (!premium && (slide.type === 'table' || (slide.type === 'appendix' && asset.preview))) {
      checkTable(asset.preview, elements.find(({ kind }) => kind === 'table')?.box, slideNumber, renderLimits, add);
    }
    if (!scene && slide.type === 'image' && !asset.preview) add('missing-image', slideNumber, { eligibleImageMetadata: false });
    return measurement;
  });
  checkStructure(slides, add, (index) => {
    const { scene, slide } = measurements[index];
    if (scene?.policy !== ADVANCED_POLICY) return scene?.layout.id ?? slide.type;
    if (slide.design.material?.consistency || slide.design.material?.page || slide.type === 'appendix') return `consistent:${index}`;
    return `rhythm:${scene.rhythm}`;
  });
  checkLayoutConsistency(measurements, add);
  const pictureReuse = [...pictureUses.values()].filter(({ slides, continuity }) => slides.size >= 3
    && (continuity.size !== 1 || continuity.has(null))).slice(0, 12).map(({ slides }) => [...slides]);
  return { findings, summary, ...(pictureReuse.length && { pictureReuse }) };
}

/** Analyzes a saved-plan snapshot. Pure: callers supply source rows and the report clock. */
export function analyzePresentationQuality(input) {
  const { presentationId, presentationVersion, sourceFiles = [], sourceDocuments = [], renderLimits = TABLE_DEFAULTS, now } = input;
  const { findings, summary, pictureReuse } = measurePresentationQuality(input, { assessFixes: true });
  summary.total = findings.length;
  summary.omitted = Math.max(0, findings.length - limits.maxFindings);
  findings.sort((a, b) => QUALITY_SEVERITIES.indexOf(b.severity) - QUALITY_SEVERITIES.indexOf(a.severity)
    || (a.slideNumber ?? 0) - (b.slideNumber ?? 0));
  const timestamp = new Date(now).toISOString();
  return presentationQualityReportSchema.parse({
    presentationId, presentationVersion,
    sourceRevisions: sourceRevisionsFor(sourceFiles, sourceDocuments),
    analysisVersion: qualityAnalysisVersion(renderLimits),
    findings: findings.slice(0, limits.maxFindings),
    ...(pictureReuse && { pictureReuse }),
    summary, createdAt: timestamp, updatedAt: timestamp, status: 'complete',
  });
}
