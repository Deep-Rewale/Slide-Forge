import sharp from 'sharp';
import { IMAGE_POLICY } from './policy.js';
const mime = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

function signature(bytes) {
  if (bytes.length < 16) return null;
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const openImage = (bytes) => sharp(bytes, { limitInputPixels: IMAGE_POLICY.pixels, failOn: 'warning', sequentialRead: true });
// No libvips operation cache or per-image native thread pool in the parser.
sharp.cache(false);
sharp.concurrency(1);

async function rendition(bytes, alpha, maxEdge, cap) {
  for (const factor of [1, .75, .5]) {
    const edge = Math.round(maxEdge * factor);
    const resized = openImage(bytes).autoOrient().toColourspace('srgb')
      .resize(edge, edge, { fit: 'inside', withoutEnlargement: true }).timeout({ seconds: 5 });
    const encoded = alpha ? resized.png({ compressionLevel: 6 })
      : resized.jpeg({ quality: 88, chromaSubsampling: '4:4:4' });
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
    if (data.length <= cap) return { contentType: mime[info.format], bytes: data, width: info.width, height: info.height };
  }
  throw new Error('Rendition exceeds byte limit.');
}

export async function prepareImage(input, expectedType) {
  const bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  const kind = signature(bytes);
  if (!kind || bytes.length > IMAGE_POLICY.inputBytes || (expectedType && expectedType !== mime[kind])) {
    throw new Error('Unsupported image signature, media type or size.');
  }
  const metadata = await openImage(bytes).metadata();
  if (metadata.format !== kind || (metadata.pages ?? 1) !== 1 || !metadata.width || !metadata.height
    || Math.max(metadata.width, metadata.height) > IMAGE_POLICY.dimension
    || metadata.width * metadata.height > IMAGE_POLICY.pixels) throw new Error('Unsupported image dimensions or animation.');

  const full = await rendition(bytes, metadata.hasAlpha, IMAGE_POLICY.exportEdge, IMAGE_POLICY.exportBytes);
  // Derive each visual rendition from the same oriented pixels. Share a
  // rendition when the existing one already fits the next resolution/byte cap.
  const smaller = (prior, edge, cap) => Math.max(prior.width, prior.height) <= edge && prior.bytes.length <= cap
    ? prior : rendition(full.bytes, metadata.hasAlpha, edge, cap);
  const preview = await smaller(full, IMAGE_POLICY.previewEdge, IMAGE_POLICY.previewBytes);
  const thumbnail = await smaller(preview, IMAGE_POLICY.thumbnailEdge, IMAGE_POLICY.thumbnailBytes);
  return { width: full.width, height: full.height,
    original: { contentType: mime[kind], bytes, width: metadata.width, height: metadata.height },
    export: full, preview, thumbnail };
}

export function collectImages() {
  let attempts = 0;
  let total = 0;
  let queue = Promise.resolve();
  const entries = [];
  const issues = [];
  const room = () => entries.length < IMAGE_POLICY.assets && attempts < IMAGE_POLICY.attempts && total < IMAGE_POLICY.fileBytes;
  const report = (reason) => {
    if (!issues.includes(reason)) issues.push(reason);
  };
  function add(bytes, contentType, details = {}) {
    if (!room()) { report('Image extraction limit reached.'); return Promise.resolve(null); }
    attempts++;
    const task = queue.then(async () => {
      if (entries.length >= IMAGE_POLICY.assets || total >= IMAGE_POLICY.fileBytes) return null;
      try {
        const image = await prepareImage(bytes, contentType);
        const size = [...new Set([image.original, image.export, image.preview, image.thumbnail])]
          .reduce((sum, { bytes }) => sum + bytes.length, 0);
        if (size + total > IMAGE_POLICY.fileBytes) {
          report('Image extraction byte limit reached.');
          return null;
        }
        total += size;
        const entry = { ...image, ...details };
        entries.push(entry);
        return entry;
      } catch {
        report('An embedded or uploaded image could not be safely decoded or resized.');
        return null;
      }
    });
    queue = task;
    return task;
  }
  return { add, room, report, issues, entries };
}

export async function preparePdfImage(image) {
  const { width, height, data } = image ?? {};
  if (!data || !width || !height || width * height > IMAGE_POLICY.pdfPixels
    || Math.max(width, height) > IMAGE_POLICY.dimension) return null;
  const channels = data.length / (width * height);
  if (channels !== 3 && channels !== 4) return null;
  return sharp(data, { raw: { width, height, channels }, limitInputPixels: IMAGE_POLICY.pdfPixels })
    .png({ compressionLevel: 3 }).timeout({ seconds: 5 }).toBuffer();
}
