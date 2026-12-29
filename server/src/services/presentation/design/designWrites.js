import { isDeepStrictEqual } from 'node:util';
import ApiError from '../../../utils/ApiError.js';
import { usesVersionedDesign } from './designPins.js';
import { resolveDesignSlide } from './resolveSlide.js';
import { ADVANCED_POLICY } from './designRegistry.js';
import { inspectPinnedComposition } from './advanced/resolve.js';

/** Write admission only. Already saved designs and checkpoints remain readable. */
export function checkDesignWrite(previous, plan, visualAssets) {
  if (!usesVersionedDesign(plan)) return;
  const existing = new Map(previous.slides.filter(({ design }) => design).map((slide) => [slide.design.slideId, slide]));
  for (const slide of plan.slides) {
    if (!slide.design) continue;
    const prior = existing.get(slide.design.slideId);
    const changedDesign = !isDeepStrictEqual(prior?.design, slide.design);
    if (changedDesign && process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES !== '1') {
      throw ApiError.unprocessable('New experimental design pins are disabled on this server.');
    }
    const switching = prior && (!isDeepStrictEqual(prior.design.layout, slide.design.layout)
      || !isDeepStrictEqual(prior.design.theme, slide.design.theme));
    if (switching && prior.textPlacement && !isDeepStrictEqual(prior.textPlacement, slide.textPlacement)) {
      throw ApiError.unprocessable('Changing designs cannot replace saved positions. Resolve the positions in a separate edit before switching.');
    }
    if (!changedDesign && isDeepStrictEqual(prior?.textPlacement, slide.textPlacement)) continue;
    if (slide.design.policy === ADVANCED_POLICY) {
      // An unchanged position can remain dormant in an explicitly accepted layout.
      // A newly written position must fit the layout currently visible in the editor.
      const preserved = isDeepStrictEqual(prior?.textPlacement, slide.textPlacement);
      if (!preserved && slide.textPlacement) {
         const { diagnostics } = resolveDesignSlide(slide, plan, { visualAssets });
         const pinned = inspectPinnedComposition(slide, plan, true, visualAssets);
        const invalid = [...diagnostics, ...pinned.reasons].find(({ code, slot }) => code === 'INCOMPATIBLE_OVERRIDE'
          && !isDeepStrictEqual(prior?.textPlacement?.[slot], slide.textPlacement?.[slot]));
        if (invalid) throw ApiError.unprocessable(`The ${invalid.slot} placement does not fit the selected design.`);
      }
      continue;
    }
    const scene = resolveDesignSlide(slide, plan);
    const fields = scene.diagnostics.filter(({ code }) => code === 'INCOMPATIBLE_OVERRIDE').map(({ slot }) => slot);
    if (fields.length) {
      throw ApiError.unprocessable(`The ${fields.join(', ')} placement does not fit the selected design. Reset or reposition it explicitly before saving.`);
    }
  }
}
