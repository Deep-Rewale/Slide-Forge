import { constrainBox, EDITABLE_TEXT } from '../planEditing.js';
import { TYPE } from '../pptx/pptxLayoutEngine.js';
import { fitText, normalizeText } from '../pptx/pptxHelpers.js';
import { fixPlacementSchema, qualityFixOperationSchema } from '../../../validators/qualityFixSchemas.js';
import { isVisibleQualityElement, measureSlide } from './qualityLayout.js';
import { QUALITY_THRESHOLDS as limits } from './qualityRules.js';

const EPSILON = 1e-9;
const sameRect = (a, b) => ['x', 'y', 'w', 'h'].every((key) => Math.abs(a[key] - b[key]) <= EPSILON);
const samePlacement = (a, b) => a && b && a.align === b.align && sameRect(a, b);
const inside = ({ x, y, w, h }) => [x, y, w, h].every(Number.isFinite)
  && w > 0 && h > 0 && x >= -EPSILON && y >= -EPSILON && x + w <= 1 + EPSILON && y + h <= 1 + EPSILON;
const intersection = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function geometryElements(elements) {
  return elements.filter((item) => item.kind === 'accent' || isVisibleQualityElement(item));
}

function uniqueIndex(elements, role) {
  const index = elements.findIndex(({ kind }) => kind === role);
  return index === elements.findLastIndex(({ kind }) => kind === role) ? index : -1;
}

function preservesReadableText(slide, item, theme) {
  const heading = item.kind === 'title';
  const subtitle = item.kind === 'subtitle';
  const min = heading ? limits.titleFont : limits.bodyFont;
  const text = slide[item.kind];
  // Editor estimates and the text-slide PPTX renderer use the same fitter, but
  // intentionally start with different point sizes for some roles.
  const fitted = fitText({
    text, boxWidth: item.box.w, boxHeight: item.box.h,
    fontSize: heading ? TYPE.title : subtitle ? TYPE.subtitle
      : slide.keyPoints.length ? Math.max(10, TYPE.body - 2) : TYPE.body,
    minFontSize: 8, maxLines: heading ? 2 : subtitle ? 1 : null,
    fontFace: heading ? theme.fontHeading : theme.fontBody,
  });
  const plain = (value) => normalizeText(value).replace(/\s+/gu, ' ');
  return item.pt >= min && fitted.fontSize >= min && !fitted.truncated && !fitted.overflow
    && plain(item.value) === plain(text) && plain(fitted.text) === plain(text);
}

function noNewGeometryProblems(before, after, moved) {
  if (before.length !== after.length || !after.every((item, index) => item.kind === before[index].kind)) return false;
  for (const index of moved) {
    const item = after[index];
    if (!inside(item.rect)) return false;
    if (after.some((other, peer) => peer !== index
      && intersection(item.rect, other.rect) > intersection(before[index].rect, before[peer].rect) + EPSILON)) return false;
  }
  return true;
}

function withPlacement(slide, operation) {
  return { ...slide, textPlacement: { ...slide.textPlacement, [operation.element]: operation.proposed } };
}

/** Only ordinary text slides have an unambiguous, shared text template here. */
export function proposeQualityFix({ finding, slide, plan, theme, elements }) {
  if (finding.issueType !== 'element-overlap' || slide?.type !== 'text' || slide.slideNumber !== finding.slideNumber) return null;
  const roles = finding.evidence.elements;
  if (!Array.isArray(roles) || roles.length !== 2) return null;
  const custom = roles.filter((role) => EDITABLE_TEXT.includes(role) && slide.textPlacement?.[role]);
  if (custom.length !== 1) return null;
  const [element] = custom;
  const before = geometryElements(elements ?? measureSlide(slide, plan, theme));
  const index = uniqueIndex(before, element);
  const peer = uniqueIndex(before, roles.find((role) => role !== element));
  if (index < 0 || peer < 0 || index === peer) return null;
  const current = fixPlacementSchema.safeParse(slide.textPlacement[element]);
  if (!current.success || !sameRect(current.data, constrainBox(current.data)) || !sameRect(current.data, before[index].rect)) return null;
  const { rect } = before[index];
  const other = before[peer].rect;
  if (intersection(rect, other) < limits.overlap * Math.min(rect.w * rect.h, other.w * other.h) - EPSILON) return null;

  // Restore only the template anchor. Keep authored dimensions and alignment.
  const defaults = measureSlide({ ...slide, textPlacement: undefined }, plan, theme);
  const anchor = defaults.find((item) => item.kind === element)?.rect;
  if (!anchor) return null;
  const { x, y } = constrainBox({ ...current.data, x: anchor.x, y: anchor.y });
  const proposed = { ...current.data, x, y };
  if (sameRect(current.data, proposed) || !sameRect(proposed, constrainBox(proposed))) return null;
  const operation = {
    kind: 'move-text-to-template',
    findingId: finding.id, ruleId: finding.issueType, slideNumber: finding.slideNumber, element,
    current: current.data, proposed,
    reason: 'Move the positioned text box toward its template anchor to separate it from the overlapping content.',
    improvement: 'The measured boxes no longer overlap; the box size, text and alignment stay the same.',
    limitations: 'Uses SlideForge’s shared layout and font estimates. Review the slide in PowerPoint if exact font rendering matters.',
  };
  const after = geometryElements(measureSlide(withPlacement(slide, operation), plan, theme));
  if (!noNewGeometryProblems(before, after, [index]) || intersection(after[index].rect, after[peer].rect) > EPSILON
    || !preservesReadableText(slide, after[index], theme)) return null;
  const validated = qualityFixOperationSchema.safeParse(operation);
  return validated.success ? validated.data : null;
}

/** Regenerate every operation from the reviewed findings, then check their combined geometry. */
export function planQualityFixes({ plan, theme, findings }) {
  let slides = plan.slides;
  const changes = new Map();
  const operations = [];
  for (const finding of findings) {
    const index = finding.slideNumber - 1;
    const slide = plan.slides[index];
    const operation = proposeQualityFix({ finding, slide, plan, theme });
    if (!operation) return { error: 'A selected finding no longer has a safe automatic fix.' };
    const previous = changes.get(index) ?? [];
    if (previous.some(({ element }) => element === operation.element)) {
      return { error: 'Two selected fixes move the same element. Preview them separately.' };
    }
    changes.set(index, [...previous, operation]);
    operations.push(operation);
  }
  for (const [index, fixes] of changes) {
    const original = plan.slides[index];
    const slide = fixes.reduce(withPlacement, original);
    const before = geometryElements(measureSlide(original, plan, theme));
    const after = geometryElements(measureSlide(slide, plan, theme));
    const moved = fixes.map(({ element }) => uniqueIndex(before, element));
    if (!noNewGeometryProblems(before, after, moved) || fixes.some((fix, index) => {
      const finding = findings.find(({ id }) => id === fix.findingId);
      const peer = uniqueIndex(before, finding.evidence.elements.find((role) => role !== fix.element));
      return !samePlacement(fix.proposed, { ...after[moved[index]].rect, align: after[moved[index]].align })
        || intersection(after[moved[index]].rect, after[peer].rect) > EPSILON;
    })) return { error: 'The selected fixes conflict when applied together.' };
    if (slides === plan.slides) slides = slides.slice();
    slides[index] = slide;
  }
  return { plan: { ...plan, slides }, operations };
}
