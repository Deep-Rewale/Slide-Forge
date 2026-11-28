/**
 * OCR abstraction.
 *
 * The image parser never talks to an engine directly: it asks this service
 * for text regions. The provider is chosen with OCR_PROVIDER:
 *
 *   tesseract (default) — tesseract.js behind a single reusable worker
 *   none                — explicitly disabled
 *
 * When the configured provider cannot run, `describe()` reports why and the
 * parser turns that into a clear processing error. This service never
 * invents text: no provider means no result, not an empty "success".
 */
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';

let workerPromise = null;
let queue = Promise.resolve();

/** Lazily create (and cache) the tesseract worker. */
async function loadWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      // Language data is downloaded on first use and cached by tesseract.js.
      return createWorker('eng');
    })().catch((error) => {
      workerPromise = null; // allow a later retry
      logger.error(`OCR worker failed to start: ${error.message}`);
      throw ApiError.unprocessable(
        'Text recognition is unavailable: the OCR engine could not be loaded. ' +
          'Check the server logs, or set OCR_PROVIDER=none to disable OCR.',
      );
    });
  }
  return workerPromise;
}

/** Which provider is configured, and whether it can run right now. */
export function describe() {
  const provider = env.ocr.provider;
  if (provider !== 'tesseract' && provider !== 'none') {
    return { provider, available: false, reason: `Unknown OCR provider "${provider}".` };
  }
  if (provider === 'none') {
    return { provider, available: false, reason: 'OCR is disabled by OCR_PROVIDER.' };
  }
  return { provider, available: true, reason: '' };
}

function toRegion(paragraph) {
  const bbox = paragraph.bbox || {};
  return {
    text: String(paragraph.text || '').trim(),
    confidence: Number(paragraph.confidence) || 0,
    bbox: {
      x: bbox.x0 || 0,
      y: bbox.y0 || 0,
      width: Math.max(0, (bbox.x1 || 0) - (bbox.x0 || 0)),
      height: Math.max(0, (bbox.y1 || 0) - (bbox.y0 || 0)),
    },
  };
}

/**
 * Recognize text in an image buffer.
 *
 * @returns {Promise<{ text: string, confidence: number, regions: Array }>}
 */
export async function recognize(imageBuffer) {
  const status = describe();
  if (!status.available) {
    throw ApiError.unprocessable(
      status.reason === 'OCR is disabled by OCR_PROVIDER.'
        ? 'Text recognition is disabled on this server (OCR_PROVIDER=none).'
        : status.reason,
    );
  }

  const worker = await loadWorker();

  // tesseract workers handle one job at a time — serialise ours.
  const job = queue.then(() => worker.recognize(imageBuffer, {}, { text: true, blocks: true }));
  queue = job.catch(() => {});
  const { data } = await job;

  const regions = [];
  for (const block of data.blocks || []) {
    for (const paragraph of block.paragraphs || []) {
      const region = toRegion(paragraph);
      if (region.text) regions.push(region);
    }
  }

  return {
    text: String(data.text || ''),
    confidence: Number(data.confidence) || 0,
    regions,
  };
}

/** Release the worker on shutdown. */
export async function shutdown() {
  if (!workerPromise) return;
  const worker = await workerPromise.catch(() => null);
  workerPromise = null;
  queue = Promise.resolve();
  if (worker) {
    try {
      await worker.terminate();
    } catch (error) {
      logger.warn(`Failed to terminate the OCR worker: ${error.message}`);
    }
  }
}

export default { describe, recognize, shutdown };
