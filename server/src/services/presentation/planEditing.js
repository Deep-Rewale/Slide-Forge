import { SAFE, SLIDE, FOOTER } from './pptx/pptxLayoutEngine.js';

export const EDITABLE_TEXT = ['title', 'subtitle', 'bodyContent'];
export const SLIDE_SAFE_BOUNDS = {
  left: SAFE.left / SLIDE.width,
  right: 1 - SAFE.right / SLIDE.width,
  top: SAFE.top / SLIDE.height,
  bottom: 1 - (SAFE.bottom + FOOTER.height + FOOTER.gap) / SLIDE.height,
};

export function normalizeBox({ x, y, w, h }) {
  return { x: x / SLIDE.width, y: y / SLIDE.height, w: w / SLIDE.width, h: h / SLIDE.height };
}

export function constrainBox({ x, y, w, h }) {
  const { left, right, top, bottom } = SLIDE_SAFE_BOUNDS;
  w = Math.min(right - left, Math.max(0.08, w));
  h = Math.min(bottom - top, Math.max(0.04, h));
  return {
    x: Math.min(right - w, Math.max(left, x)),
    y: Math.min(bottom - h, Math.max(top, y)),
    w, h,
  };
}

/** Resolved placements use their specific protected region in normalized coordinates. */
export function constrainPlacement(box, region) {
  if (!region) return constrainBox(box);
  const w = Math.min(region.w, Math.max(0.08, box.w));
  const h = Math.min(region.h, Math.max(0.035, box.h));
  return {
    x: Math.min(region.x + region.w - w, Math.max(region.x, box.x)),
    y: Math.min(region.y + region.h - h, Math.max(region.y, box.y)),
    w, h,
  };
}

export function textPlacement(entry, field, defaultBox) {
  const placement = entry.textPlacement?.[field];
  if (!placement) return { box: defaultBox };
  const { x, y, w, h } = constrainBox(placement);
  return {
    box: { x: x * SLIDE.width, y: y * SLIDE.height, w: w * SLIDE.width, h: h * SLIDE.height },
    align: placement.align,
  };
}

export function effectiveChartType(slide) {
  const type = slide.chartRecommendation?.chartType ?? 'bar';
  return type === 'bar' ? 'column' : type;
}

export function chartForType(data, type) {
  if (!data) return null;
  if (type === 'scatter' && !data.xValues?.some((x) => x !== null)) return null;
  if (type !== 'pie' && type !== 'doughnut') return data;
  const series = data.series.find(({ values }) =>
    values.every((value) => value === null || value >= 0) && values.some((value) => value > 0));
  return series ? { ...data, series: [series] } : null;
}

export function bodyTextBoxes(box, hasBody, hasPoints) {
  if (!hasBody) return { points: box, paragraph: box };
  const h = Math.max(0.4, box.h * 0.68);
  if (!hasPoints) return { points: box, paragraph: { ...box, h } };
  return {
    points: { ...box, h },
    paragraph: { ...box, y: box.y + h + 0.1, h: Math.max(0.3, box.h - h - 0.1) },
  };
}
