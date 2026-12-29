import { z } from 'zod';
import { resolveCrop } from './designFit.js';

const fraction = z.number().min(0).max(1);
const point = z.strictObject({ x: fraction, y: fraction });
const region = z.strictObject({ x: fraction, y: fraction, w: fraction.positive(), h: fraction.positive() })
  .refine(({ x, y, w, h }) => x + w <= 1 + 1e-9 && y + h <= 1 + 1e-9, 'Crop region must fit inside the source.');
export const pictureSlotSchema = z.enum(['hero', 'hero-secondary']);
export const pictureRefSchema = z.strictObject({
  fileId: z.string().regex(/^[a-f0-9]{24}$/),
  id: z.string().regex(/^[a-f0-9]{32}$/),
  revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
export const picturePlacementSchema = z.strictObject({
  ref: pictureRefSchema,
  slot: pictureSlotSchema,
  fit: z.enum(['contain', 'cover', 'original']),
  focal: point.optional(),
  window: region.optional(),
  protected: region.optional(),
  purpose: z.enum(['illustrative', 'evidence']).optional(),
  caption: z.string().trim().min(1).max(160).optional(),
  alt: z.string().trim().min(1).max(200).optional(),
  credit: z.string().trim().min(1).max(120).optional(),
  continuity: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/).optional(),
}).refine(({ window, fit }) => !window || fit === 'cover', 'A crop window requires cover.');
export const ownedPicturesSchema = z.strictObject({
  version: z.literal(1),
  placements: z.array(picturePlacementSchema).min(1).max(2),
}).refine(({ placements }) => new Set(placements.map(({ slot }) => slot)).size === placements.length
  && placements.some(({ slot }) => slot === 'hero'), 'Picture placements require one primary slot and unique slots.');

export const pictureKey = ({ fileId, id, revision }) => `${fileId}/${id}/${revision}`;
export const pinnedPictures = (plan) => [...new Map((plan?.slides ?? [])
  .flatMap(({ design }) => design?.pictures?.placements ?? []).map(({ ref }) => [pictureKey(ref), ref])).values()];

export function locatorLabel(locator) {
  if (locator.kind === 'docx') return `paragraph ${locator.paragraphIndex + 1}`;
  if (locator.kind === 'pptx') return `slide ${locator.slide}`;
  if (locator.kind === 'pdf') return `page ${locator.page}`;
  if (locator.kind === 'xlsx') return locator.sheet;
  return '';
}

const full = { x: 0, y: 0, w: 1, h: 1 };
const covers = (frame, area) => !area || (frame.x <= area.x + 1e-7 && frame.y <= area.y + 1e-7
  && frame.x + frame.w >= area.x + area.w - 1e-7 && frame.y + frame.h >= area.y + area.h - 1e-7);
const align = (value = .5) => Math.max(0, Math.min(1, value));

/** Source viewport and actual native picture box, in inches. */
export function placeOwnedPicture(asset, placement, frame) {
  const { width, height } = asset;
  const { focal = { x: .5, y: .5 }, window = full } = placement;
  const preserve = placement.purpose !== 'illustrative' || asset.classification === 'document-figure';
  let diagnostic;
  if (placement.fit === 'cover' && !preserve) {
    const crop = resolveCrop({ width: width * window.w, height: height * window.h }, focal, frame);
    const source = { x: window.x + crop.x / crop.w * window.w, y: window.y + crop.y / crop.h * window.h,
      w: frame.w / crop.w * window.w, h: frame.h / crop.h * window.h };
    if (covers(source, placement.protected)) return { box: frame, source, crop: {
      x: frame.w * source.x / source.w, y: frame.h * source.y / source.h, w: frame.w / source.w, h: frame.h / source.h,
    } };
    diagnostic = 'The requested crop cuts into the protected image region. The whole image is shown.';
  } else if (placement.fit === 'cover') diagnostic = 'Crop was replaced with whole-image fit to preserve the source figure or evidence.';

  const scale = Math.min(frame.w / width, frame.h / height, placement.fit === 'original' ? 1 / 96 : Infinity);
  const w = width * scale, h = height * scale;
  return { source: full, box: { x: frame.x + (frame.w - w) * align(focal.x), y: frame.y + (frame.h - h) * align(focal.y), w, h },
    crop: { x: 0, y: 0, w, h }, diagnostic };
}

export function recommendPictures({ assets, slide, plan, frame }) {
  const tokens = (text) => new Set(String(text ?? '').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  const subject = tokens(`${slide.title} ${slide.subtitle ?? ''} ${plan.title}`);
  const cited = slide.sourceReferences ?? [];
  const used = new Map();
  for (const { design } of plan.slides) if (design?.slideId !== slide.design?.slideId) {
    for (const { ref } of design?.pictures?.placements ?? []) {
      const key = pictureKey(ref);
      used.set(key, (used.get(key) ?? 0) + 1);
    }
  }
  return assets.map((asset) => {
    const { ref, width, height, locator } = asset;
    const reasons = [];
    if (!frame || !asset.available || width < 32 || height < 32) return { asset, eligible: false, score: 0,
      reasons: [!frame ? 'This composition has no picture slot.' : !asset.available ? 'Image rendition unavailable.' : 'Image is below 32 pixels on one side.'] };
    let score = 0;
    const refs = cited.filter(({ fileId }) => fileId === ref.fileId);
    if (refs.length) { score += 8; reasons.push('From a cited source file.'); }
    const slideRef = `pptx:s${locator.partSlide ?? locator.slide}`;
    if (refs.some(({ refKey = '' }) => locator.kind === 'pdf' && refKey === `pdf:p${locator.page}`
      || locator.kind === 'pptx' && (refKey === slideRef || refKey.startsWith(`${slideRef}e`))
      || locator.kind === 'docx' && refKey === `docx:p${locator.paragraphIndex}`
      || locator.kind === 'xlsx' && refKey.split('!')[0] === `xlsx:${locator.sheet}`)) {
      score += 8; reasons.push('From the cited page, slide, paragraph or sheet.');
    }
    if ([...tokens(`${asset.caption ?? ''} ${asset.alt ?? ''}`)].some((word) => subject.has(word))) {
      score += 4; reasons.push('An authored caption or description shares a term with the slide.');
    }
    if (Math.abs(Math.log(width / height / (frame.w / frame.h))) < .45) {
      score += 2; reasons.push('Similar aspect ratio to the slot.');
    }
    const reuse = used.get(pictureKey(ref)) ?? 0;
    if (reuse) { score -= Math.min(4, reuse); reasons.push(`Already used on ${reuse} other slide${reuse === 1 ? '' : 's'}.`); }
    if (reasons.length === 0) reasons.push('Available from a presentation source; relevance is unverified.');
    return { asset, eligible: true, score, reasons };
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score
    || (pictureKey(a.asset.ref) < pictureKey(b.asset.ref) ? -1 : 1));
}
