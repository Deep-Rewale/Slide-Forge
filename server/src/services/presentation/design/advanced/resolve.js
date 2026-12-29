import { approvedPicture } from '../designCatalog.js';
import { typographyProfile } from '../premium/resolvePremiumSlide.js';
import { advancedLayouts, advancedRegistry } from './catalog.js';
import { compose } from './compose.js';
import { compositionMaterial, requirementsFor } from './requirements.js';
import { usesStructuredFrame } from '../visualization/schema.js';
import { pictureKey } from '../ownedPictures.js';
import { pictureLayouts, pictureRegistry } from '../pictureLayouts.js';

const pin = ({ id, version }) => ({ id, version });
const structural = new Set(['MISSING_STRUCTURE', 'MISSING_BODY', 'MISSING_ASSET', 'MISSING_METRIC', 'MISSING_LEDGER']);

function treatments(slide, plan, pictureAvailable, forced, visualAssets) {
  const { design } = slide;
  const theme = typographyProfile(advancedRegistry.theme(design.theme), design);
  const material = compositionMaterial(slide);
  const available = (asset) => asset && (typeof pictureAvailable === 'function'
    ? pictureAvailable(asset.id) : pictureAvailable);
  const picture = (asset) => available(asset) && approvedPicture(design.policy, asset, design.layout.version);
  const placements = design.pictures?.placements ?? [];
  const owned = (slot) => {
    const placement = placements.find((entry) => entry.slot === slot);
    const asset = placement && visualAssets?.get(pictureKey(placement.ref));
    return asset?.available && asset.width >= 32 && asset.height >= 32 ? { ...asset, id: pictureKey(asset.ref), placement } : null;
  };
  const art = { primary: owned('hero') ?? picture(design.asset), secondary: owned('hero-secondary') ?? picture(material.second) };
  const layouts = [...(placements.length ? pictureLayouts(design.theme, slide.type) : []), ...advancedLayouts(design.theme, slide.type)];
  const requested = pictureRegistry.layout(design.layout);
  const fallback = requested.fallback && advancedRegistry.layout(requested.fallback);
  const ordered = forced || usesStructuredFrame(design.visualization) ? [requested]
    : [...new Set([requested, fallback, ...layouts].filter(Boolean))];
  const evaluate = (layout) => {
    const reasons = requirementsFor(layout, slide, material, art);
    if (art.primary?.placement && layout.bleed.includes('hero')) {
      const { placement, classification } = art.primary;
      if (placement.fit !== 'cover' || placement.purpose !== 'illustrative' || classification === 'document-figure' || placement.protected) {
        reasons.push({ code: 'PICTURE_BLEED_FALLBACK', slot: 'hero',
          message: 'This picture needs an inset frame so the full image or protected content stays visible.' });
      }
    }
    if (reasons.length) return { layout, reasons, scene: null };
    const first = compose(layout, theme, slide, plan, material, art, { fitOnly: true });
    const compactFlow = layout.slots.some(({ name }) => name === 'flow')
      && first.diagnostics.some(({ code }) => code === 'TEXT_OVERFLOW');
    const compact = compactFlow && compose(layout, theme, slide, plan, material, art, { fitOnly: true, compactFlow });
    const useCompact = compact && compact.diagnostics.length < first.diagnostics.length;
    const scene = useCompact ? compact : first;
    const reflowed = useCompact || scene.elements.some(({ fit }) => fit?.status === 'reduced');
    return { layout, reasons: scene.diagnostics.filter(({ code }) => !['CROP_FALLBACK', 'MEDIA_ATTRIBUTION_IN_NOTES'].includes(code)),
      scene, reflowed, compactFlow: Boolean(useCompact) };
  };
  return { theme, material, art, requested, evaluations: ordered.map(evaluate) };
}

/** Treat the requested layout as a pin; any substitute remains transient and reviewable. */
export function resolveAdvancedSlide(slide, plan, pictureAvailable, visualAssets) {
  const { theme, material, art, requested, evaluations } = treatments(slide, plan, pictureAvailable, false, visualAssets);
  const fits = ({ scene, reasons }) => scene && reasons.length === 0;
  const overrideOnly = ({ scene, reasons }) => scene && reasons.every(({ code }) => code === 'INCOMPATIBLE_OVERRIDE');
  const loss = ({ reasons }) => reasons.reduce((sum, { code, slot }) => sum + (slot === 'title' || code === 'HIDDEN_CITATION' ? 8
    : ['UNDISPLAYED_EVIDENCE', 'UNDISPLAYED_ASSET', 'LEDGER_OVERFLOW'].includes(code) ? 4
      : code === 'INCOMPATIBLE_OVERRIDE' ? 0 : 1), 0);
  const eligible = evaluations.find(fits);
  const selected = eligible ?? evaluations.find(overrideOnly)
    ?? evaluations.filter(({ scene }) => scene).sort((a, b) => loss(a) - loss(b))[0];
  // The terminal reading layout has no structural prerequisites.
  const scene = compose(selected.layout, theme, slide, plan, material, art, { compactFlow: selected.compactFlow });
  const fallback = selected.layout !== requested;
  if (fallback) scene.diagnostics.unshift({
    code: 'COMPOSITION_FALLBACK',
    message: `Showing ${selected.layout.presentation.label} because ${requested.presentation.label} cannot show the saved content in its protected regions.`,
  }, ...evaluations[0].reasons.filter(({ code }) => structural.has(code)
    || ['UNSPECIFIED_UNITS', 'MIXED_UNITS', 'PLOT_DENSITY', 'UNSUPPORTED_CHART', 'VISUAL_INELIGIBLE', 'PICTURE_BLEED_FALLBACK'].includes(code)));
  if (fallback && !scene.visualizationReview && evaluations[0].scene?.visualizationReview) {
    scene.visualizationReview = { ...evaluations[0].scene.visualizationReview,
      resolved: scene.elements.some(({ kind }) => kind === 'table') ? 'ledger' : 'notes' };
  }
  const visual = slide.design.visualization;
  if (visual?.kind === 'chart' && scene.visualizationReview?.resolved === 'ledger') {
    const requested = scene.visualizationReview.candidates.find(({ form }) => form === visual.form);
    for (const reason of requested?.reasons ?? []) {
      if (!scene.diagnostics.some(({ code }) => code === reason.code)) scene.diagnostics.push({ ...reason, slot: 'chart' });
    }
  }
  scene.comparison = {
    requested: pin(requested),
    resolved: pin(selected.layout),
    fallback,
    reflowed: Boolean(selected.reflowed),
    candidates: evaluations.map(({ layout, reasons, reflowed }) => ({
      ...pin(layout), label: layout.presentation.label, family: layout.advanced.family, rhythm: layout.advanced.rhythm,
      eligible: reasons.length === 0, reflowed: Boolean(reflowed), reasons, native: layout.native,
    })),
  };
  return scene;
}

export function inspectPinnedComposition(slide, plan, pictureAvailable = true, visualAssets) {
  return treatments(slide, plan, pictureAvailable, true, visualAssets).evaluations[0];
}
