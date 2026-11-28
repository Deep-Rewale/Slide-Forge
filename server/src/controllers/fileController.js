import asyncHandler from '../utils/asyncHandler.js';
import { CONTENT_PREVIEW_LIMITS } from '../config/constants.js';
import * as fileService from '../services/fileService.js';
import sourceReferenceService from '../services/sourceReferenceService.js';

/** Slice a document into the inspector preview, reporting what was cut. */
function previewDocument(document) {
  const limits = CONTENT_PREVIEW_LIMITS;

  // Each element carries a human label built by the same service that
  // produced its references, so the UI never re-implements source formatting.
  const labeled = (element) =>
    element?.source
      ? { ...element, source: { ...element.source, label: sourceReferenceService.describe(element.source) } }
      : element;

  const textBlocks = (document.textBlocks || []).slice(0, limits.textBlocks).map(labeled);
  const sections = (document.sections || []).slice(0, limits.sections).map(labeled);
  const tables = (document.tables || []).slice(0, limits.tables).map((table) => ({
    ...labeled(table),
    rows: (table.rows || []).slice(0, limits.tableRows),
  }));
  const images = (document.images || []).slice(0, limits.images).map(labeled);
  const sheets = (document.sheets || []).slice(0, limits.sheets).map((sheet) => ({
    ...labeled(sheet),
    rows: (sheet.rows || []).slice(0, limits.sheetRows),
  }));
  const sourceReferences = (document.sourceReferences || [])
    .slice(0, limits.sourceReferences)
    .map((reference) => ({ ...reference, label: sourceReferenceService.describe(reference) }));

  const shown = (items, total) => ({ shown: items.length, total });

  return {
    documentId: String(document._id),
    fileId: String(document.file),
    fileName: document.fileName,
    fileType: document.fileType,
    metadata: document.metadata || {},
    textBlocks,
    sections,
    tables,
    images,
    sheets,
    sourceReferences,
    stats: document.stats || {},
    preview: {
      textBlocks: shown(textBlocks.length, document.textBlocks?.length || 0),
      sections: shown(sections.length, document.sections?.length || 0),
      tables: shown(tables.length, document.tables?.length || 0),
      images: shown(images.length, document.images?.length || 0),
      sheets: shown(sheets.length, document.sheets?.length || 0),
      sourceReferences: shown(
        sourceReferences.length,
        document.sourceReferences?.length || 0,
      ),
    },
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

/** POST /api/projects/:id/files/upload */
export const upload = asyncHandler(async (req, res) => {
  const files = await fileService.uploadFiles(
    req.user.id,
    req.params.id,
    req.uploadRecords || [],
  );
  res.status(201).json({
    success: true,
    data: { files: files.map((file) => fileService.toPublicFile(file)) },
  });
});

/** GET /api/projects/:id/files */
export const list = asyncHandler(async (req, res) => {
  const files = await fileService.listFiles(req.user.id, req.params.id);
  res.status(200).json({
    success: true,
    data: { files: files.map((file) => fileService.toPublicFile(file)) },
  });
});

/** GET /api/files/:fileId */
export const get = asyncHandler(async (req, res) => {
  const file = await fileService.getFile(req.user.id, req.params.fileId);
  res.status(200).json({ success: true, data: { file: fileService.toPublicFile(file) } });
});

/** GET /api/files/:fileId/status */
export const status = asyncHandler(async (req, res) => {
  const status = await fileService.getFileStatus(req.user.id, req.params.fileId);
  res.status(200).json({ success: true, data: { status } });
});

/** GET /api/files/:fileId/content */
export const content = asyncHandler(async (req, res) => {
  const { file, document } = await fileService.getFileContent(req.user.id, req.params.fileId);
  res.status(200).json({
    success: true,
    data: {
      file: fileService.toPublicFile(file),
      document: previewDocument(document),
    },
  });
});

/** POST /api/files/:fileId/reprocess */
export const reprocess = asyncHandler(async (req, res) => {
  const file = await fileService.reprocessFile(req.user.id, req.params.fileId);
  res.status(202).json({ success: true, data: { file: fileService.toPublicFile(file) } });
});

/** DELETE /api/files/:fileId */
export const remove = asyncHandler(async (req, res) => {
  const result = await fileService.deleteFile(req.user.id, req.params.fileId);
  res.status(200).json({ success: true, data: result });
});
