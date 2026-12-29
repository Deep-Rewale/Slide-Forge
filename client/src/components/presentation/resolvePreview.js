import { resolveDesignSlide } from '../../../../server/src/services/presentation/design/resolveSlide.js';

export function resolvePreview(slide, plan, visualAssets) {
  try {
    return { scene: resolveDesignSlide(slide, plan, { visualAssets }), error: null };
  } catch (error) {
    return { scene: null, error: `This experimental design cannot be previewed. ${error.issues?.[0]?.message ?? error.message}` };
  }
}
