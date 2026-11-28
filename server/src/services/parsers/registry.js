/**
 * Parser registry — maps a canonical file kind to its parser module.
 *
 * One module per format lives in this directory. Modules are loaded lazily
 * and cached, so booting the API does not pull in pdf.js, mammoth, exceljs
 * and tesseract before anything needs them.
 */
import ApiError from '../../utils/ApiError.js';

const LOADERS = {
  pdf: () => import('./pdfParser.js'),
  docx: () => import('./docxParser.js'),
  xlsx: () => import('./xlsxParser.js'),
  csv: () => import('./csvParser.js'),
  pptx: () => import('./pptxParser.js'),
  txt: () => import('./txtParser.js'),
  png: () => import('./imageParser.js'),
  jpeg: () => import('./imageParser.js'),
  webp: () => import('./imageParser.js'),
};

const cache = new Map();

/** Resolve the parser for a kind; loads the module on first use. */
export async function getParser(kind) {
  const loader = LOADERS[kind];
  if (!loader) {
    throw ApiError.unprocessable(`No parser is registered for file type "${kind}".`);
  }

  if (!cache.has(kind)) {
    const pending = loader()
      .then((module) => module.default)
      .catch((error) => {
        cache.delete(kind); // a failed import must not be cached forever
        throw error;
      });
    cache.set(kind, pending);
  }

  return cache.get(kind);
}

export default { getParser };
