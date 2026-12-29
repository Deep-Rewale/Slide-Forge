import { createHash } from 'node:crypto';

export const IMAGE_POLICY = Object.freeze({
  inputBytes: 8 * 1024 * 1024, pixels: 12_000_000, dimension: 8192, assets: 12, attempts: 24,
  fileBytes: 24 * 1024 * 1024, exportBytes: 1024 * 1024, previewBytes: 512 * 1024, thumbnailBytes: 96 * 1024,
  exportEdge: 1920, previewEdge: 960, thumbnailEdge: 224, pdfPages: 24, pdfPixels: 4_000_000,
  deckBytes: 24 * 1024 * 1024,
});
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
