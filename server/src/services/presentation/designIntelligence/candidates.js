import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { ADVANCED_POLICY } from '../design/designRegistry.js';
import { slideDesignSchema } from '../design/designPins.js';
import { advancedLayouts, advancedRegistry, signatureLayouts } from '../design/advanced/catalog.js';
import { inspectPinnedComposition } from '../design/advanced/resolve.js';
import { proposeContinuation, reviewSequence } from '../design/advanced/review.js';
import { pictureLayouts, pictureRegistry } from '../design/pictureLayouts.js';
import { locatorLabel, pictureKey, recommendPictures } from '../design/ownedPictures.js';
import { usesStructuredFrame } from '../design/visualization/schema.js';
import { visualFrame } from '../design/visualization/catalog.js';
import { evaluateCharts } from '../design/visualization/charts.js';
import { checkResolvedLayout, measureResolvedElements } from '../quality/qualityLayout.js';
import { gridCandidates } from '../pptx/pptxData.js';
import { DESIGN_LIMITS, themeOptions, themePin } from './contract.js';

const pin = ({ id, version }) => ({ id, version });
const short = (value, max = 100) => String(value ?? '').replace(/\s+/gu, ' ').trim().slice(0, max);
const dataTypes = new Set(['chart', 'table', 'metric']);
const reading = (theme) => ({ id: `e-${theme.id}-reading`, version: 1 });
const curatedChartForms = ['column', 'grouped-column', 'bar', 'grouped-bar', 'line', 'scatter',
  'combination', 'stacked-column', 'stacked-bar', 'area', 'pie', 'doughnut'];

export function stableId(key) {
  const hex = createHash('sha256').update(key).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function briefFor(row, request, assets) {
  const { plan } = row;
  const supplied = { ...request.brief,
    ...(row.objective && { objective: short(row.objective, 220) }),
    ...(row.audience && { audience: short(row.audience, 160) }),
    ...(row.requestedSlideCount && { length: row.requestedSlideCount }),
    ...(request.preferredTheme && { preferredTheme: request.preferredTheme }) };
  const types = {};
  for (const { type } of plan.slides) types[type] = (types[type] ?? 0) + 1;
  return {
    supplied,
    defaults: { purpose: 'inform', tone: 'neutral', density: 'balanced', visualPreference: 'balanced', allowSourcePictures: true },
    observed: { title: short(plan.title, 150), slides: plan.slides.length, types, sourcePictures: assets.length,
      citations: plan.slides.filter(({ sourceReferences }) => sourceReferences?.length).length,
      evidence: plan.slides.filter(({ chartData, tableData, design }) => chartData || tableData || design?.visualization).length },
  };
}

/** Preserve the current theme for every pinned slide, including mixed-theme decks. */
export function themeContext(plan, request) {
  const themes = [...new Set(plan.slides.flatMap(({ design }) => design ? [design.theme.id] : []))];
  const locked = themes.length !== 0 || request.mode === 'preferred';
  const density = request.brief?.density;
  const fallback = density === 'detailed' ? 'data-intelligence' : density === 'concise' ? 'venture' : 'boardroom';
  return { locked, themes, fallback: themes[0] ?? request.preferredTheme ?? fallback,
    candidates: locked ? themeOptions.filter(({ id }) => id === (themes[0] ?? request.preferredTheme)) : themeOptions };
}

export function validatePreference(plan, request) {
  return !request.preferredTheme || plan.slides.every(({ design }) => !design || design.theme.id === request.preferredTheme);
}

// Derive a new plot only from an explicitly cited, single worksheet with
// literal unit-bearing headers and a complete bounded grid. All other fresh
// plans keep their legacy chart/table derivation unchanged.
export function citedChart(slide, grids) {
  if (slide.type !== 'chart' || slide.chartData || slide.design || slide.chartRecommendation?.chartType === 'scatter') return null;
  const cited = grids.filter(({ fileId, name, kind }) => kind === 'sheet' && slide.sourceReferences.some((ref) =>
    ref.fileId === fileId && ref.format === 'xlsx' && ref.sheet === name));
  if (cited.length !== 1) return null;
  const { fileId, fileName, name, header, body } = cited[0];
  if (body.length < 2 || body.length > 10 || header.length < 2 || header.length > 4) return null;
  const units = header.slice(1).map((series) => ({ series, unit: /\((count|USD|EUR|hours|days|%)\)$/.exec(series)?.[1] }));
  if (units.some(({ series, unit }) => !unit || series.length > 48) || new Set(units.map(({ unit }) => unit)).size !== 1) return null;
  const categories = body.map(([label]) => label);
  if (categories.some((label) => !label?.trim() || label.length > 80)
    || body.some((row) => row.length !== header.length || row.slice(1).some((value) => value !== ''
      && !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)))) return null;
  const series = units.map(({ series: name }, index) => ({ name, values: body.map((row) => row[index + 1] === '' ? null : Number(row[index + 1])) }));
  return {
    chartData: { title: slide.title.slice(0, 180), categories, series, source: { fileId, fileName, kind: 'sheet', grid: name } },
    evidence: { period: 'Source categories', units },
  };
}

export function cleanComposition(slide, plan, assets) {
  if (!slideDesignSchema.safeParse(slide.design).success) return null;
  if (!pictureRegistry.supports(slide.design.theme, slide.design.layout, slide.type)) return null;
  const { scene, reasons } = inspectPinnedComposition(slide, plan, true, assets);
  if (!scene || reasons.length) return null;
  let invalid = false;
  checkResolvedLayout(scene, measureResolvedElements(scene), slide.slideNumber, (rule, _, evidence) => {
    if (['element-overlap', 'invalid-element-bounds', 'element-outside-bounds', 'element-exceeds-bounds'].includes(rule)
      && !['CROP_FALLBACK', 'MEDIA_ATTRIBUTION_IN_NOTES'].includes(evidence.diagnostic)) invalid = true;
  });
  return invalid ? null : scene;
}

function diagramOptions(visual) {
  if (visual?.kind !== 'diagram') return [visual];
  if (visual.family === 'timeline') return [visual, { ...visual, orientation: visual.orientation === 'vertical' ? 'horizontal' : 'vertical' }];
  if (['horizontal', 'vertical'].includes(visual.family)) {
    return [visual, { ...visual, family: visual.family === 'vertical' ? 'horizontal' : 'vertical' }];
  }
  return [visual];
}

function suggestion(scene, slide, score = 0, asset) {
  const layout = pictureRegistry.layout(scene.layout);
  const visual = scene.elements.find(({ kind }) => kind === 'chart')?.chartType
    ?? scene.visualizationReview?.resolved ?? (scene.elements.some(({ kind }) => kind === 'table') ? 'ledger' : undefined);
  return { entry: slide, score, layout: layout.presentation.label, layoutPin: scene.layout, rhythm: scene.rhythm,
    ...(visual && { visual }), ...(asset && { picture: {
      locator: short(locatorLabel(asset.locator), 60), caption: short(asset.caption ?? asset.alt, 80), classification: asset.classification,
      size: [asset.width, asset.height],
    } }) };
}

function optionsFor({ slide, plan, theme, request, visualAssets, grids, key, canContinue }) {
  const original = slide.design;
  if (original && (original.policy !== ADVANCED_POLICY || original.theme.id !== theme.id)) return [];
  const newChart = citedChart(slide, grids);
  if (!original && (slide.type === 'chart' && !slide.chartData && !newChart
    || ['table', 'appendix'].includes(slide.type) && slide.tableRecommendation && !slide.tableData)) return [];
  const base = newChart ? { ...slide, chartData: newChart.chartData } : slide;
  const design = original ?? { slideId: stableId(key), policy: ADVANCED_POLICY, theme, layout: reading(theme),
    ...(newChart && { evidence: newChart.evidence }) };
  const visual = design.visualization;
  const layouts = usesStructuredFrame(visual) ? [pictureRegistry.layout(visualFrame(theme, design.layout.version))]
    : [...signatureLayouts(theme, slide.type), ...advancedLayouts(theme, slide.type), ...pictureLayouts(theme, slide.type)];
  const choices = [];
  function add(layout, visualization, asset, bias) {
    if (!original && slide.type === 'image' && !asset) return;
    const nextDesign = { ...design, layout: pin(layout), ...(visualization && { visualization }),
      ...(asset && { pictures: { version: 1, placements: [{ ref: asset.ref, slot: 'hero', fit: 'contain', purpose: 'evidence' }] } }) };
    if (isDeepStrictEqual(original, nextDesign)) return;
    let entry = { ...base, design: nextDesign };
    const density = request.brief?.density;
    if (!original && layout.slots.some(({ name }) => name === 'flow') && !usesStructuredFrame(visualization)
      && (base.keyPoints.length + Number(Boolean(base.bodyContent)) > 1) && ['concise', 'detailed'].includes(density)) {
      const variation = { ...entry, design: { ...nextDesign, customization: {
        version: 1, density: density === 'concise' ? 'spacious' : 'compact',
      } } };
      if (cleanComposition(variation, plan, visualAssets)) entry = variation;
    }
    const scene = cleanComposition(entry, plan, visualAssets);
    if (!scene) return;
    const resolved = scene.visualizationReview?.resolved;
    if (visualization?.kind === 'chart' && resolved !== visualization.form && !scene.elements.some(({ kind }) => kind === 'table')) return;
    if (usesStructuredFrame(visualization) && resolved === 'notes') return;
    if (visual?.kind !== 'chart' && scene.visualizationReview?.reasons?.some(({ code }) => code === 'VISUAL_INELIGIBLE')) return;
    if (slide.type === 'chart' && !scene.elements.some(({ kind }) => kind === 'chart' || kind === 'table')) return;
    const score = bias + ({ signature: 8, 'wide-plot': 5, reading: 0 }[layout.advanced.family] ?? 3)
      + (scene.elements.some(({ kind }) => kind === 'chart') ? 6 : 0)
      + (asset ? 6 : 0) + (entry.design.customization?.density ? 1 : 0)
      + (request.brief?.visualPreference === 'typographic' && ['reading', 'split-text', 'three-regions'].includes(scene.rhythm) ? 4 : 0)
      - (scene.elements.filter(({ fit }) => fit?.status === 'reduced').length * (density === 'concise' ? 3 : 1.4));
    choices.push(suggestion(scene, entry, score, asset));
  }

  const fixedLayouts = request.brief?.keepLayouts ? layouts.filter(({ id, version }) =>
    id === original?.layout.id && version === original.layout.version) : layouts;
  for (const layout of original?.material?.consistency ? [] : fixedLayouts) {
    if (base.chartData && (!visual || visual.kind === 'chart') && layout.slots.some(({ name }) => name === 'chart')) {
      const slot = layout.slots.find(({ name }) => name === 'chart');
      const envelope = visual ?? { version: 1, kind: 'chart', form: 'column' };
      const chartContext = { ...base, design: { ...design, visualization: envelope } };
      const allowed = new Set(evaluateCharts(advancedRegistry.theme(theme), slot.box, chartContext).candidates
        .filter(({ eligible }) => eligible).map(({ form }) => form));
      const desired = envelope.whole ? ['pie', 'doughnut', ...curatedChartForms]
        : envelope.sharedScope ? ['stacked-column', 'stacked-bar', ...curatedChartForms]
          : design.evidence?.order === 'time' ? ['line', 'combination', 'area', ...curatedChartForms]
            : base.chartData.series.length > 1 ? ['grouped-column', 'grouped-bar', ...curatedChartForms] : curatedChartForms;
      for (const form of [...new Set([envelope.form, ...desired])].filter((form) => allowed.has(form)).slice(0, 4)) {
        add(layout, { ...envelope, form }, null, form === desired[0] ? 1 : 0);
      }
    } else {
      for (const option of diagramOptions(visual)) add(layout, option, null, 0);
    }
    const slot = layout.slots.find(({ name }) => name === 'hero');
    if (!slot || design.asset || design.pictures || design.material?.second || request.brief?.allowSourcePictures === false
      || (slide.type !== 'image' && request.brief?.visualPreference !== 'imagery')) continue;
    const cited = new Set(slide.sourceReferences.map(({ fileId }) => fileId));
    const assets = [...visualAssets.values()].filter(({ ref }) => cited.has(ref.fileId));
    for (const { asset, score } of recommendPictures({ assets, slide, plan, frame: slot.box }).filter(({ eligible }) => eligible).slice(0, 2)) {
      add(layout, visual, asset, Math.min(score, 16) / 4);
    }
  }

  // Do not turn notes-only readouts with unknown charts into misleading
  // visuals. Report changes to the reading layout only when it fits.
  const ranked = choices.sort((a, b) => b.score - a.score);
  const diverse = [];
  const seen = new Set();
  for (const choice of ranked) {
    const picture = choice.entry.design.pictures?.placements[0]?.ref;
    const group = [choice.rhythm, choice.visual, picture ? pictureKey(picture) : ''].join('|');
    if (!seen.has(group)) diverse.push(choice);
    seen.add(group);
  }
  const selected = diverse.slice(0, DESIGN_LIMITS.candidatesPerSlide);
  if (canContinue && request.brief?.allowContinuation !== false && !request.brief?.keepLayouts
    && selected.length < DESIGN_LIMITS.candidatesPerSlide && !original?.pictures) {
    const at = slide.slideNumber - 1;
    const slideWithPin = { ...base, design };
    const snapshot = { ...plan, slides: plan.slides.with(at, slideWithPin) };
    let n = 0;
    const continuation = proposeContinuation(snapshot, at, { createId: () => stableId(`${key}/page/${++n}`) });
    if (continuation.pages.length > 1) selected.push({
      pages: continuation.pages, score: -5, layout: 'Reviewed continuation', layoutPin: continuation.pages[0].design.layout,
      rhythm: 'reading', continuation: continuation.pages.length,
    });
  }
  return selected;
}

export function deckSignals(plan, assets) {
  const issues = reviewSequence(plan, assets).slice(0, 12).map(({ start, end, rhythm }) =>
    ({ kind: 'repeated-composition', from: start + 1, to: end + 1, rhythm }));
  const slides = plan.slides;
  let stack = 0;
  for (const [i, slide] of slides.entries()) {
    if (slide.design?.material?.consistency || !dataTypes.has(slide.type)) stack = 0;
    else if (++stack === 3) issues.push({ kind: 'consecutive-data', from: i - 1, to: i + 1 });
    if (slide.type === 'section' && ['section', 'title'].includes(slides[i - 1]?.type)) issues.push({ kind: 'adjacent-sections', from: i, to: i + 1 });
    if ((slide.bodyContent?.length ?? 0) + (slide.keyPoints ?? []).join(' ').length > 550) issues.push({ kind: 'dense-copy', from: i + 1, to: i + 1 });
    if (i >= 2 && slide.title === slides[i - 1].title && slide.title === slides[i - 2].title) {
      issues.push({ kind: 'repeated-headlines', from: i - 1, to: i + 1 });
    }
    const ownPicture = ({ design }) => design?.pictures?.placements[0] ?? design?.asset;
    if (i >= 2 && [slide, slides[i - 1], slides[i - 2]].every((s) => !s.design?.material?.consistency
      && ownPicture(s) && !ownPicture(s).continuity && !s.design?.continuity && s.design.layout.id === slide.design?.layout.id)) {
      issues.push({ kind: 'repeated-picture-frame', from: i - 1, to: i + 1 });
    }
  }
  return issues.slice(0, 18);
}

export function buildSlideCatalog({ row, theme, request, assets, documents, allowContinuation }) {
  const { plan } = row;
  const grids = gridCandidates(documents);
  const visualAssets = new Map(assets.map((asset) => [pictureKey(asset.ref), asset]));
  return plan.slides.map((slide, i) => {
    const choiceTheme = slide.design?.theme ?? themePin(theme);
    const key = `${row._id}/${row.planVersion ?? 0}/${i + 1}`;
    const options = optionsFor({ slide, plan, theme: choiceTheme, request, visualAssets, grids, key,
      canContinue: allowContinuation && Boolean(slide.design || slide.bodyContent?.length > 420) });
    const current = slide.design && pictureRegistry.layout(slide.design.layout)?.advanced;
    return { id: `s${i + 1}`, stableId: slide.design?.slideId ?? stableId(key), type: slide.type,
      title: short(slide.title, 100), content: short(`${slide.bodyContent} ${slide.keyPoints.join(' ')}`, 150),
      currentRhythm: current?.rhythm ?? slide.type, consistency: slide.design?.material?.consistency ?? null,
      options: options.map((option, index) => ({ ...option, id: `c${index + 1}` })) };
  });
}

export function promptSlides(catalog) {
  return catalog.map(({ options, stableId: _private, ...slide }) => ({ ...slide,
    options: options.map(({ id, layout, rhythm, visual, picture, continuation }) => ({ id, layout, rhythm, visual, picture, continuation })) }));
}

export function applyChoices(plan, catalog, selected) {
  let available = DESIGN_LIMITS.slides - plan.slides.length;
  const changes = [];
  const slides = plan.slides.flatMap((slide, index) => {
    const entry = catalog[index];
    const selectedId = selected.get(entry.id);
    const choice = entry.options.find(({ id }) => id === selectedId);
    if (!choice || (choice.continuation ?? 1) - 1 > available) return [slide];
    if (choice.continuation) available -= choice.continuation - 1;
    const { id, layout, layoutPin, rhythm, visual, picture, continuation } = choice;
    changes.push({ slideNumber: index + 1, slideId: entry.stableId, candidate: id, layout, layoutPin, rhythm,
      ...(visual && { visual }), ...(picture && { picture }), ...(continuation && { continuation }) });
    return choice.pages ?? [choice.entry];
  }).map((slide, index) => slide.slideNumber === index + 1 ? slide : { ...slide, slideNumber: index + 1 });
  return { plan: { ...plan, slides, estimatedSlideCount: slides.length }, changes };
}
