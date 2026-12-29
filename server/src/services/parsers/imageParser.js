/**
 * Image parser (PNG / JPEG / WEBP).
 *
 * Two independent things are extracted:
 *   1. image metadata — format and pixel dimensions read straight from the
 *      file headers (no decoding, no extra dependency);
 *   2. OCR text — through the OCRService provider abstraction, keeping each
 *      recognized region's bounding box so every line can cite a
 *      `textRegion` source reference.
 *
 * If OCR is unavailable the parse fails with a clear error: an image whose
 * text could not be read must never be recorded as a successful empty
 * extraction.
 */
import fsp from 'node:fs/promises';
import { EXTRACTION_LIMITS } from '../../config/constants.js';
import ApiError from '../../utils/ApiError.js';
import { src } from '../sourceReferenceService.js';
import ocrService from '../ocrService.js';
import { cleanText, clampText } from './helpers.js';

/** Read pixel dimensions from a PNG header (IHDR chunk). */
function pngSize(buffer) {
  if (buffer.length < 24) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/** Walk JPEG segments until a start-of-frame marker gives the size. */
function jpegSize(buffer) {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];

    // Standalone markers carry no payload.
    if (marker === 0x00 || marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    // End of image / start of scan: no frame header ahead.
    if (marker === 0xd9 || marker === 0xda) return null;

    // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }

    offset += 2 + buffer.readUInt16BE(offset + 2);
  }
  return null;
}

/** Read a WEBP canvas size from its VP8 / VP8L / VP8X chunk. */
function webpSize(buffer) {
  if (buffer.length < 30) return null;
  const chunk = buffer.toString('ascii', 12, 16);

  if (chunk === 'VP8 ') {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') {
    const width = buffer[24] | (buffer[25] << 8) | (buffer[26] << 16);
    const height = buffer[27] | (buffer[28] << 8) | (buffer[29] << 16);
    return { width: width + 1, height: height + 1 };
  }
  return null;
}

/** Pixel dimensions for a format, or null when the header is unhelpful. */
export function readImageSize(buffer, format) {
  if (format === 'png') return pngSize(buffer);
  if (format === 'jpeg') return jpegSize(buffer);
  if (format === 'webp') return webpSize(buffer);
  return null;
}

const CONTENT_TYPES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

export default {
  id: 'image',

  async parse({ filePath, fileName, extension, pictures }) {
    const buffer = await fsp.readFile(filePath);
    const dimensions = readImageSize(buffer, extension);

    if (!dimensions || !dimensions.width || !dimensions.height) {
      throw ApiError.unprocessable(`Could not read the image header of "${fileName}".`);
    }

    const visual = pictures && await pictures.add(buffer, CONTENT_TYPES[extension], { locator: { kind: 'upload' } });
    if (pictures && !visual) throw ApiError.unprocessable('This image exceeds safe image-processing limits or could not be decoded.');
    const ocr = await ocrService.recognize(buffer);
    const provider = ocrService.describe().provider;

    const textBlocks = [];
    for (const region of ocr.regions) {
      for (const line of region.text.split('\n')) {
        const text = cleanText(line);
        if (!text) continue;
        if (textBlocks.length >= EXTRACTION_LIMITS.maxTextBlocks) break;
        textBlocks.push({
          type: 'paragraph',
          text: clampText(text),
          source: src.image(region.bbox),
        });
      }
    }

    const image = {
      name: fileName,
      contentType: CONTENT_TYPES[extension] || 'application/octet-stream',
      width: dimensions.width,
      height: dimensions.height,
      ocr: {
        performed: true,
        provider,
        confidence: ocr.confidence,
        regionCount: ocr.regions.length,
      },
      source: src.image({ x: 0, y: 0, width: dimensions.width, height: dimensions.height }),
    };

    return {
      metadata: {
        format: extension,
        width: dimensions.width,
        height: dimensions.height,
        ocr: {
          provider,
          performed: true,
          confidence: ocr.confidence,
          regionCount: ocr.regions.length,
          textLength: ocr.text.length,
        },
      },
      textBlocks,
      sections: [],
      tables: [],
      images: [image],
      sheets: [],
    };
  },
};
