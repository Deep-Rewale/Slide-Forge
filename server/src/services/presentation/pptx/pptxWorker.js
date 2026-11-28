import { parentPort, workerData } from 'node:worker_threads';
import { renderPresentation } from './pptxRenderer.js';
import { validateGeneratedPptx } from './pptxValidation.js';

const { input, maxFileSizeBytes } = workerData;
const result = await renderPresentation(input);
const validation = await validateGeneratedPptx(result.buffer, {
  expectedSlideCount: result.slideCount,
  expectedTitle: input.presentationPlan.title,
  expectNotes: result.notesCount > 0,
  maxFileSizeBytes,
});

if (!validation.ok) {
  parentPort.postMessage({ validation });
} else {
  parentPort.postMessage({ result, validation }, [result.buffer.buffer]);
}
