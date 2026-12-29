import { isDeepStrictEqual } from 'node:util';
import { editedPlanSchema } from '../../../validators/planEditingSchemas.js';
import ApiError from '../../../utils/ApiError.js';
import { ADVANCED_POLICY } from '../design/designRegistry.js';
import { advancedLayouts, signatureLayouts } from '../design/advanced/catalog.js';
import { pictureLayouts, pictureRegistry } from '../design/pictureLayouts.js';
import { pictureKey } from '../design/ownedPictures.js';
import { resolveDesignSlide } from '../design/resolveSlide.js';
import { visualFrame } from '../design/visualization/catalog.js';
import { usesStructuredFrame } from '../design/visualization/schema.js';
import { resolveTheme, THEME_IDS } from '../pptx/pptxTheme.js';
import { DESIGN_LIMITS, DESIGN_RECOMMENDATION_VERSION, themePin } from './contract.js';
import { cleanComposition, stableId } from './candidates.js';

const pin = ({ id, version }) => ({ id, version });
const assetMap = (assets) => new Map(assets.map((asset) => [pictureKey(asset.ref), asset]));
const noFit = (slide) => ApiError.unprocessable(
  `Slide ${slide.slideNumber} cannot use that design while keeping its visible content, citations and editable objects. Choose another design.`);
export const isStandardSwitch = (operation) => operation?.kind === 'theme' && THEME_IDS.includes(operation.theme);

function candidates(slide, theme) {
  if (usesStructuredFrame(slide.design?.visualization)) {
    const version = slide.design.layout.version;
    return (slide.design.visualization.kind === 'diagram' ? [version, version === 1 ? 2 : 1] : [version])
      .map((pin) => pictureRegistry.layout(visualFrame(theme, pin)));
  }
  const layouts = [...signatureLayouts(theme, slide.type), ...advancedLayouts(theme, slide.type), ...pictureLayouts(theme, slide.type)];
  const family = slide.design && pictureRegistry.layout(slide.design.layout)?.advanced.family;
  // Prefer the equivalent family before trying other approved treatments.
  return layouts.sort((a, b) => Number(b.advanced.family === family) - Number(a.advanced.family === family));
}

const viewport = ({ source, crop, box }) => source
  ?? { x: crop.x / crop.w, y: crop.y / crop.h, w: box.w / crop.w, h: box.h / crop.h };

function preservedScene(before, after) {
  return !before || before.elements.every((item) => {
    const { id, kind, contentRef, role } = item;
    if (kind === 'shape' && role !== 'connector' || !contentRef
      || ['meta', 'diagnostic', 'evidence-label'].includes(role)) return true;
    const target = after.elements.find((other) => other.id === id && other.kind === kind);
    if (!target) return false;
    if (kind === 'chart') return item.chartType === target.chartType && isDeepStrictEqual(item.data, target.data);
    if (kind === 'table') return isDeepStrictEqual(item.data, target.data);
    if (kind === 'image') {
      const priorCrop = viewport(item);
      const nextCrop = viewport(target);
      return item.asset.id === target.asset.id && ['x', 'y', 'w', 'h'].every((field) => Math.abs(priorCrop[field] - nextCrop[field]) < 1e-7);
    }
    return role !== 'connector' || isDeepStrictEqual(item.relationship, target.relationship);
  });
}

function compatible(slide, plan, assets, before, design) {
  const entry = { ...slide, design };
  const scene = cleanComposition(entry, plan, assets);
  if (!scene || !preservedScene(before, scene) || scene.diagnostics.some(({ code }) => code === 'CROP_FALLBACK')) return null;
  if (slide.chartData && !scene.elements.some(({ kind }) => kind === 'chart')
    || slide.tableData && !scene.elements.some(({ kind }) => kind === 'table')) return null;
  return { entry, scene };
}

function variation(design, { typography, accent, density }) {
  const { fontProfile, customization, ...base } = design;
  const spacing = density ? (density === 'theme' ? undefined : density) : customization?.density;
  return { ...base, ...(typography === 'portable' && { fontProfile: 'portable' }),
    ...(accent === 'neutral' || spacing ? { customization: { version: 1,
      ...(accent === 'neutral' && { accent }), ...(spacing && { density: spacing }) } } : {}) };
}

export function manualLayoutOptions({ row, slideNumber, assets }) {
  const { plan } = row;
  const slide = plan.slides[slideNumber - 1];
  const design = slide?.design;
  if (design?.policy !== ADVANCED_POLICY) return { layouts: [], densities: [], typography: false, accent: false };
  const visuals = assetMap(assets);
  const before = resolveDesignSlide(slide, plan, { visualAssets: visuals });
  const layouts = candidates(slide, design.theme).filter((layout) => !isDeepStrictEqual(pin(layout), design.layout)
    && compatible(slide, plan, visuals, before, { ...design, layout: pin(layout) }));
  const densities = ['theme', 'compact', 'spacious'].filter((density) => {
    const next = variation(design, { typography: design.fontProfile ?? 'theme', accent: design.customization?.accent, density });
    const result = compatible(slide, plan, visuals, before, next);
    return result?.scene.elements.filter(({ flowItem }) => flowItem).length >= 2;
  });
  const currentTypography = design.fontProfile ?? 'theme';
  const currentAccent = design.customization?.accent ?? 'theme';
  const fontScene = compatible(slide, plan, visuals, before, variation(design, {
    typography: currentTypography === 'theme' ? 'portable' : 'theme', accent: currentAccent,
  }))?.scene;
  const accentScene = compatible(slide, plan, visuals, before, variation(design, {
    typography: currentTypography, accent: currentAccent === 'theme' ? 'neutral' : 'theme',
  }))?.scene;
  return {
    layouts: layouts.map((layout) => ({ ...pin(layout), label: layout.presentation.label })), densities,
    typography: Boolean(fontScene?.elements.some(({ id, typography }) => typography
      && before.elements.find((element) => element.id === id)?.typography?.face !== typography.face)),
    accent: Boolean(accentScene?.elements.some(({ id, color, style }) => {
      const prior = before.elements.find((element) => element.id === id);
      return prior?.color !== color || prior?.style?.fill !== style?.fill;
    })),
  };
}

/** Reconstructed from the saved revision for the worker, preview and acceptance. */
export function manualDesign({ row, operation, assets }) {
  const { plan } = row;
  const visuals = assetMap(assets);
  const oldStyle = resolveTheme(row.visualStyle);
  const style = isStandardSwitch(operation) ? operation.theme : oldStyle.id;
  const changes = [];
  let theme = style;
  let slides = plan.slides;
  if (isStandardSwitch(operation)) {
    if (slides.some(({ design }) => design)) {
      throw ApiError.unprocessable('Standard palettes cannot replace premium pins without removing saved design information.');
    }
    if (style !== oldStyle.id) for (const slide of slides) changes.push({
      slideNumber: slide.slideNumber, layout: resolveTheme(style).name, explanation: 'Apply the standard palette without changing the layout.',
    });
  } else {
    const switching = operation.kind === 'theme';
    if (!switching && !slides[operation.slideNumber - 1]) throw ApiError.unprocessable('The selected slide is unavailable.');
    if (switching) theme = operation.theme;
    slides = slides.map((slide, index) => {
      const original = slide.design;
      if (!switching && slide.slideNumber !== operation.slideNumber) return slide;
      if (switching && original?.theme.id === theme) return slide;
      if (!switching && original?.policy !== ADVANCED_POLICY) throw noFit(slide);
      // Legacy renderers can derive evidence and image bytes during export; a
      // palette switch must never discard those objects or reinterpret them.
      if (!original && (['chart', 'table', 'image'].includes(slide.type)
        || slide.chartData || slide.tableData || slide.tableRecommendation || slide.chartRecommendation)) throw noFit(slide);
      const before = original && resolveDesignSlide(slide, plan, { visualAssets: visuals });
      let result;
      if (switching) {
        const target = themePin(theme);
        const design = { ...original, policy: ADVANCED_POLICY, theme: target,
          slideId: original?.slideId ?? stableId(`${row._id}/${row.planVersion ?? 0}/${index + 1}`) };
        for (const layout of candidates(slide, target)) {
          result = compatible(slide, plan, visuals, before, { ...design, layout: pin(layout) });
          if (result) break;
        }
      } else {
        theme = original.theme.id;
        const design = operation.kind === 'layout' ? { ...original, layout: operation.layout } : variation(original, operation);
        if (isDeepStrictEqual(design, original)) return slide;
        result = compatible(slide, plan, visuals, before, design);
        if (operation.density && operation.density !== 'theme'
          && !(result?.scene.elements.filter(({ flowItem }) => flowItem).length >= 2)) throw noFit(slide);
      }
      if (!result) throw noFit(slide);
      changes.push({ slideNumber: slide.slideNumber, slideId: result.entry.design.slideId,
        layout: pictureRegistry.layout(result.scene.layout).presentation.label, layoutPin: result.scene.layout,
        explanation: switching ? 'Keep the saved slide content and native objects in the selected theme.'
          : 'Apply the selected treatment to this slide.' });
      return result.entry;
    });
  }
  const preview = slides === plan.slides ? plan : { ...plan, slides };
  if (!editedPlanSchema.safeParse(preview).success || Buffer.byteLength(JSON.stringify(preview)) > DESIGN_LIMITS.previewBytes) {
    throw ApiError.unprocessable('This design change exceeds the editable plan or checkpoint budget.');
  }
  return { plan: preview, style, changes, summary: {
    version: DESIGN_RECOMMENDATION_VERSION, mode: 'manual', theme, changes, signals: [], diagnostics: [],
  } };
}
