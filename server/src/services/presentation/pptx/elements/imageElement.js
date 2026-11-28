/**
 * Image elements — placed only from extracted/uploaded assets.
 *
 * Images are embedded as base64 data URIs (never as filesystem paths or
 * URLs): PptxGenJS writes the bytes into `ppt/media/*`, so the deck is
 * self-contained and leaks no server paths. Only formats the upload layer
 * accepts (png/jpeg/webp) plus common embedded document media (gif) are
 * placed; anything else is skipped so the caller can warn.
 *
 * The renderer never downloads anything from the internet.
 */
import { addPanel } from './shapeElement.js';
import { mix } from '../pptxHelpers.js';
import { detectKindFromBytes } from '../../../../utils/fileSignature.js';
import { imageSize } from 'image-size';

/** Content types we will embed in a deck. */
const EMBEDDABLE = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

export function matchesImageType(contentType, head) {
  if (contentType === 'image/gif') return /^(GIF87a|GIF89a)$/.test(head.toString('ascii', 0, 6));
  if (contentType === 'image/bmp') return head[0] === 0x42 && head[1] === 0x4d;
  const expected = contentType === 'image/jpg' ? 'image/jpeg' : contentType;
  return expected === `image/${detectKindFromBytes(head)}`;
}

/**
 * Place an image inside `box`, contained (never cropped).
 *
 * @param {object} slide PptxGenJS slide
 * @param {{ box: object, theme: object, image?: { contentType?: string,
 *           data?: string } }} spec
 * @returns {{ placed: boolean, reason: 'ok'|'missing'|'unsupported' }}
 */
export function addImageElement(slide, spec) {
  const { box, theme, image } = spec;

  if (!image || !image.data) return { placed: false, reason: 'missing' };

  const contentType = String(image.contentType || '').toLowerCase();
  if (!EMBEDDABLE.has(contentType)) return { placed: false, reason: 'unsupported' };
  if (!matchesImageType(contentType, Buffer.from(image.data.slice(0, 24), 'base64'))) {
    return { placed: false, reason: 'unsupported' };
  }
  let dimensions;
  try {
    dimensions = imageSize(Buffer.from(image.data, 'base64'));
  } catch {
    return { placed: false, reason: 'unsupported' };
  }
  if (!dimensions.width || !dimensions.height) return { placed: false, reason: 'unsupported' };

  // A soft frame keeps the image legible against any theme background.
  addPanel(slide, {
    box,
    theme,
    fill: mix(theme.background, theme.primary, 0.05),
    radius: theme.cornerRadius,
  });

  const inset = 0.08;
  const scale = Math.min(
    Math.max(0.2, box.w - inset * 2) / dimensions.width,
    Math.max(0.2, box.h - inset * 2) / dimensions.height,
  );
  const w = dimensions.width * scale;
  const h = dimensions.height * scale;
  slide.addImage({
    data: `data:${contentType === 'image/jpg' ? 'image/jpeg' : contentType};base64,${image.data}`,
    x: box.x + (box.w - w) / 2,
    y: box.y + (box.h - h) / 2,
    w,
    h,
  });

  return { placed: true, reason: 'ok' };
}

/** Is this content type something we can embed? */
export function isEmbeddable(contentType) {
  return EMBEDDABLE.has(String(contentType || '').toLowerCase());
}

export default { addImageElement, isEmbeddable };
