import { QUALITY_ANALYSIS_VERSION } from './qualityRules.js';

export function sourceRevisionsFor(sourceFiles, documents) {
  const sources = new Map(documents.map((document) => [String(document.file), document]));
  return [...new Set(sourceFiles.map(String))].sort().map((fileId) => {
    const document = sources.get(fileId);
    return {
      fileId,
      documentId: document?._id == null ? null : String(document._id),
      processingRevision: document?.processingRevision ?? null,
      updatedAt: document?.updatedAt ? new Date(document.updatedAt).toISOString() : null,
    };
  });
}

const revisionKey = (rows) => rows.map(({ fileId, documentId, processingRevision, updatedAt }) =>
  JSON.stringify([fileId, documentId, processingRevision, updatedAt])).sort().join('\n');

export function isQualityReportFresh(report, { presentationId, presentationVersion, sourceRevisions, analysisVersion = QUALITY_ANALYSIS_VERSION }) {
  return Boolean(report && report.presentationId === presentationId
    && report.presentationVersion === presentationVersion
    && report.analysisVersion === analysisVersion
    && revisionKey(report.sourceRevisions) === revisionKey(sourceRevisions));
}

/** Order-insensitive identity equality — used to deduplicate queued analysis jobs. */
export function sameQualityIdentity(a, b) {
  return Boolean(a && b)
    && a.presentationId === b.presentationId
    && a.presentationVersion === b.presentationVersion
    && a.analysisVersion === b.analysisVersion
    && revisionKey(a.sourceRevisions ?? []) === revisionKey(b.sourceRevisions ?? []);
}
