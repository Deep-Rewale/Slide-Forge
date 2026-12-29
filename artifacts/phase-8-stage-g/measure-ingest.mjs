import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { inspectOfficeArchive } from '../../server/src/services/parsers/officeArchive.js';
import { collectImages, prepareImage } from '../../server/src/services/visualAssets/imageProcessing.js';

const root = new URL('./sources/', import.meta.url);
const embedded = [
  ['pdf', 'field-survey.pdf'], ['docx', 'specimen-record.docx'],
  ['pptx', 'bench-trials.pptx'], ['xlsx', 'calibration.xlsx'],
];
const extraction = [];
for (const [format, name] of embedded) {
  const { default: parser } = await import(`../../server/src/services/parsers/${format}Parser.js`);
  const filePath = fileURLToPath(new URL(name, root));
  const pictures = collectImages();
  const started = performance.now();
  if (format !== 'pdf') await inspectOfficeArchive(filePath);
  await parser.parse({ filePath, fileName: name, pictures });
  extraction.push({ format, ms: Math.round(performance.now() - started), assets: pictures.entries.length });
}
const processing = [];
for (const [name, mime] of [
  ['lamp-prototype.png', 'image/png'], ['quay-panorama.jpg', 'image/jpeg'], ['enclosure-study.webp', 'image/webp'],
]) {
  const bytes = await readFile(new URL(name, root));
  const samples = [];
  for (let index = 0; index < 6; index++) {
    const started = performance.now();
    await prepareImage(bytes, mime);
    if (index) samples.push(performance.now() - started);
  }
  processing.push({ name, bytes: bytes.length, medianMs: Number(samples.sort((a, b) => a - b)[2].toFixed(1)) });
}
const results = { node: process.version, extraction, processing, peakProcessMiB: Math.round(process.resourceUsage().maxRSS / 1024) };
await writeFile(new URL('./ingestion.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`);
console.log(results);
