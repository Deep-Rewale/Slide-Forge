import { footerBox } from '../pptx/pptxLayoutEngine.js';
import { EDITABLE_TEXT, normalizeBox } from '../planEditing.js';
import { previewLayout } from '../previewLayout.js';
import { QUALITY_THRESHOLDS as limits } from './qualityRules.js';
import { resolveDesignSlide } from '../design/resolveSlide.js';

const contentRoles = new Set([
  'title', 'subtitle', 'bodyContent', 'keyPoints', 'meta', 'metric', 'chart', 'table', 'step', 'image', 'footer',
]);
const hasContent = (value) => Array.isArray(value) ? value.some(Boolean) : Boolean(value);
export const isVisibleQualityElement = ({ kind, value }) => contentRoles.has(kind) && hasContent(value);
const rectangle = ({ x, y, w, h }) => [x, y, w, h].map((value) => Number.isFinite(value) ? value : null);
const validRect = ({ x, y, w, h }) => [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0;

function checkBounds(rect, kind, measurement, slideNumber, add) {
  const evidence = { element: kind, measurement, rect: rectangle(rect) };
  if (!validRect(rect)) {
    add('invalid-element-bounds', slideNumber, evidence);
    return;
  }
  const { x, y, w, h } = rect;
  if (x >= 1 || y >= 1 || x + w <= 0 || y + h <= 0) {
    add('element-outside-bounds', slideNumber, evidence);
  } else if (x < -limits.boundsTolerance || y < -limits.boundsTolerance
    || x + w > 1 + limits.boundsTolerance || y + h > 1 + limits.boundsTolerance) {
    add('element-exceeds-bounds', slideNumber, evidence);
  }
}

function overlapShare(a, b) {
  const width = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (width * height) / Math.min(a.w * a.h, b.w * b.h);
}

export function measureResolvedElements(scene) {
  const { width, height } = scene.canvas;
  return scene.elements.map((element) => {
    const { x, y, w, h } = element.box;
    return {
      ...element, kind: element.slot === 'hero-secondary' || element.slot === 'hero' ? 'image' : element.slot.startsWith('point-') ? 'keyPoints'
        : element.slot === 'metric-value' ? 'metric' : element.slot,
      value: element.fit?.status === 'overflow' ? null : element.text ?? element.data ?? element.asset,
      rect: { x: x / width, y: y / height, w: w / width, h: h / height },
      pt: element.fit?.points,
    };
  });
}

const designFindings = {
  TEXT_OVERFLOW: 'element-exceeds-bounds',
  HIDDEN_CITATION: 'element-exceeds-bounds',
  INCOMPATIBLE_OVERRIDE: 'invalid-element-bounds',
  CONTENT_DENSITY: 'excessive-text',
  MISSING_EVIDENCE: 'missing-chart-data',
  UNSPECIFIED_UNITS: 'invalid-chart-data',
  MIXED_UNITS: 'invalid-chart-data',
  UNSUPPORTED_CHART: 'invalid-chart-data',
  PLOT_DENSITY: 'invalid-chart-data',
  MISSING_LABELS: 'missing-chart-labels',
  LEDGER_OVERFLOW: 'excessive-table-rows',
  MISSING_LEDGER: 'empty-table',
  MISSING_ASSET: 'missing-image',
  UNDISPLAYED_ASSET: 'missing-image',
  CROP_FALLBACK: 'invalid-element-bounds',
  PICTURE_BLEED_FALLBACK: 'invalid-element-bounds',
  MEDIA_ATTRIBUTION_IN_NOTES: 'element-exceeds-bounds',
  UNDISPLAYED_EVIDENCE: 'empty-table',
};

export function checkResolvedLayout(scene, elements, slideNumber, add) {
  for (const { id, kind, rect, allowBleed, asset, crop, source } of elements) {
    // An authorization on a named picture covers clipping at the canvas
    // edge only; it cannot excuse a misplaced picture or any text.
    const isCanvasPicture = kind === 'image' && allowBleed && validRect(rect)
      && rect.x <= 0 && rect.y <= 0 && rect.x + rect.w >= 1 && rect.y + rect.h >= 1
      && id === `${scene.slideId}/hero`;
    if (!isCanvasPicture) checkBounds(rect, kind, 'resolved-design', slideNumber, add);
    if (asset?.ref && (!source || !crop || !validRect(source) || source.x < -1e-6 || source.y < -1e-6
      || source.x + source.w > 1.000001 || source.y + source.h > 1.000001
      || Math.abs(Math.log(crop.w / crop.h / (asset.width / asset.height))) > .001)) {
      add('invalid-element-bounds', slideNumber, { diagnostic: 'INVALID_PICTURE_GEOMETRY', element: kind });
    }
  }
  for (const [index, a] of elements.entries()) {
    for (const b of elements.slice(index + 1)) {
      if (!validRect(a.rect) || !validRect(b.rect)
        || (a.allowedOverlaps.includes(b.id) && b.allowedOverlaps.includes(a.id))) continue;
      const fraction = overlapShare(a.rect, b.rect);
      const threshold = a.role === 'citation' || b.role === 'citation' ? limits.boundsTolerance : limits.overlap;
      if (fraction >= threshold) add('element-overlap', slideNumber, {
        elements: [a.kind, b.kind], firstRect: rectangle(a.rect), secondRect: rectangle(b.rect),
        overlapShare: fraction, threshold,
      });
    }
  }
  for (const { code, message, slot } of scene.diagnostics) {
    const finding = code === 'VISUAL_INELIGIBLE'
      ? slot === 'chart' ? 'invalid-chart-data' : 'invalid-element-bounds'
      : designFindings[code];
    if (finding) add(finding, slideNumber, { diagnostic: code, message, element: slot ?? null });
  }
}

export function measureSlide(slide, plan, theme, asset) {
  if (slide.design) return measureResolvedElements(resolveDesignSlide(slide, plan));
  const overrides = slide.textPlacement;
  if (!overrides) return previewLayout(slide, plan, theme, asset);
  // Invalid legacy geometry is reported separately; never pass NaN to fitting.
  const placement = Object.fromEntries(Object.entries(overrides)
    .filter(([field, rect]) => EDITABLE_TEXT.includes(field) && rect && validRect(rect)));
  return previewLayout({ ...slide, textPlacement: placement }, plan, theme, asset);
}

export function checkSlideLayout({ slide, slideNumber, elements, wordCount, defaultBody }, add) {
  const visible = elements.filter(isVisibleQualityElement);
  for (const field of EDITABLE_TEXT) {
    const rect = slide.textPlacement?.[field];
    if (rect && visible.some(({ kind }) => kind === field)) checkBounds(rect, field, 'saved-override', slideNumber, add);
  }
  for (const { kind, rect, pt } of visible) {
    checkBounds(rect, kind, 'resolved-preview', slideNumber, add);
    if (!['title', 'subtitle', 'bodyContent'].includes(kind) || !Number.isFinite(pt)) continue;
    const threshold = kind === 'title' ? limits.titleFont : limits.bodyFont;
    if (pt < threshold) add('small-text', slideNumber, { element: kind, points: pt, threshold });
  }
  for (const [index, a] of visible.entries()) {
    for (const b of visible.slice(index + 1)) {
      if (!validRect(a.rect) || !validRect(b.rect)) continue;
      const fraction = overlapShare(a.rect, b.rect);
      if (fraction >= limits.overlap) add('element-overlap', slideNumber, {
        elements: [a.kind, b.kind], firstRect: rectangle(a.rect), secondRect: rectangle(b.rect),
        overlapShare: fraction, threshold: limits.overlap,
      });
    }
  }
  const body = visible.find(({ kind }) => kind === 'bodyContent')?.rect;
  if (defaultBody && body && wordCount > limits.bulletWords) {
    const occupiedShare = (body.w * body.h) / (defaultBody.w * defaultBody.h);
    if (occupiedShare < limits.bodyAreaShare) add('excessive-empty-space', slideNumber, {
      element: 'bodyContent', occupiedShare, threshold: limits.bodyAreaShare, wordCount,
      actualRect: rectangle(body), templateRect: rectangle(defaultBody),
    });
  }
}

function compare(rows, issueType, value, threshold, unit, add) {
  const measured = rows.map((row) => ({ ...row, value: value(row) })).filter((row) => Number.isFinite(row.value));
  if (measured.length < 2) return;
  const baseline = measured.find(({ preferred }) => preferred) ?? measured[0];
  for (const row of measured) {
    if (Math.abs(row.value - baseline.value) + limits.boundsTolerance < threshold) continue;
    add(issueType, row.slideNumber, { measured: row.value, baseline: baseline.value, baselineSlide: baseline.slideNumber, threshold, unit });
  }
}

export function checkLayoutConsistency(measurements, add) {
  const groups = new Map();
  const footerAnchor = normalizeBox(footerBox(true));
  for (const { slide, slideNumber, elements, scene } of measurements) {
    const [title, subtitle, body, footer] = ['title', 'subtitle', 'bodyContent', 'footer']
      .map((role) => elements.find(({ kind, value }) => kind === role && hasContent(value)));
    if (!scene && footer && Math.max(Math.abs(footer.rect.x - footerAnchor.x), Math.abs(footer.rect.y - footerAnchor.y)) >= limits.marginDelta) {
      add('inconsistent-footer', slideNumber, {
        actualRect: rectangle(footer.rect), expectedRect: rectangle(footerAnchor), threshold: limits.marginDelta,
      });
    }
    const key = JSON.stringify([slide.type, Boolean(subtitle), slide.keyPoints.length > 0, Boolean(footer), scene?.layout, scene?.theme]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ slideNumber, title, subtitle, body, preferred: !slide.textPlacement });
  }
  for (const rows of groups.values()) {
    // Larger fitted type is the reference for comparable roles; the template is preferred for position.
    compare([...rows].sort((a, b) => (b.title?.pt ?? 0) - (a.title?.pt ?? 0)).map((row) => ({ ...row, preferred: false })),
      'inconsistent-title-size', (row) => row.title?.pt, limits.comparableFontDelta, 'pt', add);
    compare([...rows].sort((a, b) => (b.body?.pt ?? 0) - (a.body?.pt ?? 0)).map((row) => ({ ...row, preferred: false })),
      'inconsistent-body-size', (row) => row.body?.pt, limits.comparableFontDelta, 'pt', add);
    compare(rows, 'inconsistent-margins', (row) => row.title?.rect.x, limits.marginDelta, 'slide-width-share', add);
    compare(rows, 'inconsistent-spacing', ({ title, subtitle }) =>
      title && subtitle ? subtitle.rect.y - title.rect.y - title.rect.h : null, limits.spacingDelta, 'slide-height-share', add);
  }
}
