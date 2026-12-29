/**
 * Document parsing pipeline.
 *
 * Chooses the parser for the file's kind from the registry (the same kind
 * upload validation approved), runs it against the stored bytes, normalizes
 * the result, leaving persistence to the file job that holds the active claim.
 */
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import storageService from './storageService.js';
import { normalize } from './normalizationService.js';
import env from '../config/env.js';
import { Worker } from 'node:worker_threads';

function parseInWorker(filePath, file) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./parsers/parserWorker.js', import.meta.url), {
      workerData: {
        filePath,
        fileName: file.originalName,
        extension: file.extension,
        mimeType: file.mimeType,
        size: file.size,
      },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    const timer = setTimeout(() => {
      worker.terminate().catch(() => {});
      reject(ApiError.unprocessable('File processing exceeded its time limit.'));
    }, 90_000);
    worker.once('message', (result) => {
      clearTimeout(timer);
      if (result.error) reject(ApiError.unprocessable(result.error));
      else resolve(result);
    });
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Parser worker exited without a result.'));
    });
  });
}

/**
 * @param {object} file an UploadedFile document (or lean equivalent)
 * @returns {Promise<{document: object, parserType: string}>}
 */
export async function extractDocument(file) {
  try {
    const { parsed, parserType, pictures, pictureIssues } = await storageService.withLocalFile(
      file.storagePath, env.upload.maxFileSizeBytes, (filePath) => parseInWorker(filePath, file),
    );
    return { document: normalize({ parsed, file }), parserType, pictures, pictureIssues };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('parser.failed', { parser: file.extension, type: error.name });
    if (env.storage.provider === 's3' && (error.$metadata || error.name === 'AbortError')
      && !['NoSuchKey', 'NotFound'].includes(error.name)) {
      throw ApiError.serviceUnavailable('Source storage is temporarily unavailable. Please try again.');
    }
    throw ApiError.unprocessable(
      `"${file.originalName}" could not be read as ${String(file.extension).toUpperCase()}.`,
    );
  }
}

export default { extractDocument };
