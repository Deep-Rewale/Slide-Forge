import { parentPort, workerData } from 'node:worker_threads';
import { getParser } from './registry.js';
import { inspectOfficeArchive } from './officeArchive.js';
import { shutdown } from '../ocrService.js';
import ApiError from '../../utils/ApiError.js';

try {
  const parser = await getParser(workerData.extension);
  if (['docx', 'pptx', 'xlsx'].includes(parser.id)) await inspectOfficeArchive(workerData.filePath);
  const parsed = await parser.parse(workerData);
  parentPort.postMessage({ parsed, parserType: parser.id });
} catch (error) {
  const message = error instanceof ApiError ? error.message
    : `"${workerData.fileName}" could not be read as ${workerData.extension.toUpperCase()}.`;
  parentPort.postMessage({ error: message });
} finally {
  await shutdown();
  parentPort.close();
}
