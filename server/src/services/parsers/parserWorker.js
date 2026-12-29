import { parentPort, workerData } from 'node:worker_threads';
import { getParser } from './registry.js';
import { inspectOfficeArchive } from './officeArchive.js';
import { shutdown } from '../ocrService.js';
import ApiError from '../../utils/ApiError.js';
import { collectImages } from '../visualAssets/imageProcessing.js';

try {
  const parser = await getParser(workerData.extension);
  if (['docx', 'pptx', 'xlsx'].includes(parser.id)) await inspectOfficeArchive(workerData.filePath);
  const pictures = collectImages();
  const parsed = await parser.parse({ ...workerData, pictures });
  parentPort.postMessage({ parsed, parserType: parser.id,
    pictures: pictures.entries.filter(({ locator }) => locator), pictureIssues: pictures.issues });
} catch (error) {
  const message = error instanceof ApiError ? error.message
    : `"${workerData.fileName}" could not be read as ${workerData.extension.toUpperCase()}.`;
  parentPort.postMessage({ error: message });
} finally {
  await shutdown();
  parentPort.close();
}
