/**
 * Shared domain constants.
 *
 * Every enum-like value used by models, validation and (later) the planning
 * pipeline lives here so nothing is hard-coded in multiple places.
 */

export const USER_ROLES = Object.freeze(['user', 'admin']);

export const PROJECT_STATUSES = Object.freeze(['active', 'archived']);

export const FILE_PROCESSING_STATUSES = Object.freeze(['uploaded', 'processing', 'processed', 'failed']);

/**
 * Presentation lifecycle:
 *   draft → analyzing → planned → generating → generated
 *                              ↘ failed (planning or generation — see
 *                                `processingError` vs `generationError`)
 * `ready` was a Phase 1 placeholder that no code ever set; Phase 4 replaced
 * it with `generated`, the state that only exists after a validated PPTX
 * has been written to storage.
 */
export const PRESENTATION_STATUSES = Object.freeze([
  'draft',
  'analyzing',
  'planned',
  'generating',
  'generated',
  'failed',
]);

/**
 * PPTX generation sub-status (`Presentation.generationStatus`). Mirrors the
 * lifecycle of one render attempt independently of the plan lifecycle, so
 * `GET /api/presentations/:id/status` can answer `queued | generating |
 * generated | failed` even while the main status is `failed`.
 */
export const GENERATION_STATUSES = Object.freeze([
  'none',
  'queued',
  'generating',
  'generated',
  'failed',
]);

export const PRESENTATION_TYPES = Object.freeze([
  'business',
  'academic',
  'research',
  'sales',
  'pitch-deck',
  'training',
  'marketing',
  'report',
  'general',
]);

export const VISUAL_STYLES = Object.freeze([
  'professional',
  'minimal',
  'modern',
  'corporate',
  'academic',
  'creative',
  'dark',
  'clean',
]);

/**
 * Controlled slide-type vocabulary. The AI may only pick from this list —
 * never free-form strings — so Phase 4 can map every type to a layout.
 * Includes both the planning types (section, executive-summary, metric,
 * appendix) and the rendering types the Slide model already accepts.
 */
export const SLIDE_TYPES = Object.freeze([
  'title',
  'agenda',
  'section',
  'executive-summary',
  'summary',
  'text',
  'bullets',
  'metric',
  'comparison',
  'timeline',
  'process',
  'statistics',
  'chart',
  'table',
  'image',
  'quote',
  'conclusion',
  'recommendations',
  'appendix',
]);

/**
 * The exact slide types a *plan* may contain (spec-controlled enum).
 * A subset of SLIDE_TYPES: the plan vocabulary is deliberately narrower so
 * the AI cannot invent types Phase 4 would not know how to lay out.
 */
export const PLAN_SLIDE_TYPES = Object.freeze([
  'title',
  'agenda',
  'section',
  'executive-summary',
  'text',
  'comparison',
  'metric',
  'chart',
  'table',
  'timeline',
  'process',
  'quote',
  'image',
  'conclusion',
  'appendix',
]);

/**
 * Bounds for AI planning requests. These keep one planning call's context
 * and output bounded no matter how large the source material grows, and cap
 * how much a single user can spend per request.
 */
export const PLANNING_LIMITS = Object.freeze({
  maxFilesPerPlan: 10,
  minSlides: 3,
  maxSlides: 30,
  defaultSlides: 10,
  /** Characters of source digest sent to the model per analysis call. */
  maxContextChars: 48_000,
  /**
   * Hard ceiling on the total digest for one planning request. Beyond this
   * the request is rejected (422) instead of silently truncating a third
   * of the user's source material.
   */
  maxTotalContextChars: 192_000,
  /** Hard ceiling on how many analysis calls one planning request may make. */
  maxAnalysisUnits: 12,
  /** Structured-completion attempts (first try + repairs) per AI call. */
  maxAttemptsPerCall: 3,
});

/**
 * Bounds for PPTX generation. Every value is overridable through the
 * environment (see config/env.js) and enforced by the renderer, so a huge
 * plan or a pathological table can never produce an unreadable deck or an
 * unbounded file.
 */
export const GENERATION_LIMITS = Object.freeze({
  /** Hard cap on slides written to one PPTX (extra slides → CONTENT_REDUCED). */
  maxSlidesPerPresentation: 60,
  /** Data rows rendered on one slide before the table is summarized. */
  maxTableRowsPerSlide: 18,
  /** Columns rendered on one slide before the table is split. */
  maxTableColumnsPerSlide: 10,
  /** Bullets rendered on one slide before content is reduced. */
  maxBulletsPerSlide: 8,
  /** Images placed on one slide. */
  maxImagesPerSlide: 4,
  /** Total bytes a generated PPTX may reach (validation fails beyond this). */
  maxGenerationFileSize: 40 * 1024 * 1024,
  /** Warnings kept per generation (bounded record size). */
  maxWarningsPerGeneration: 100,
});

/**
 * Structured generation warnings. Warnings never fail a generation — they
 * tell the user what was reduced, dropped or substituted. Fatal problems
 * (no plan, invalid plan, unwritable/invalid PPTX) fail the run instead.
 */
export const GENERATION_WARNING_CODES = Object.freeze([
  'TEXT_OVERFLOW',
  'TABLE_TRUNCATED',
  'TABLE_SPLIT',
  'MISSING_IMAGE',
  'MISSING_CHART_DATA',
  'UNSUPPORTED_CONTENT',
  'FONT_FALLBACK',
  'MISSING_SOURCE_REFERENCE',
  'CONTENT_REDUCED',
]);

/**
 * Version of the deterministic renderer (plan → PPTX). Recorded on every
 * generated file so an old deck can be traced to the code that produced it.
 */
export const RENDERER_VERSION = '1.0.0';

/**
 * Accepted upload MIME types mapped to their canonical file kind.
 * The client-declared MIME type is only a hint — the stored kind is decided
 * by extension + magic-byte verification (see utils/fileSignature.js).
 */
export const SUPPORTED_MIME_TYPES = Object.freeze({
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'csv',
  'text/csv': 'csv',
  'application/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/webp': 'webp',
});

/** Accepted extensions — the primary gate for uploads. */
export const SUPPORTED_EXTENSIONS = Object.freeze([
  'pdf',
  'docx',
  'xlsx',
  'csv',
  'pptx',
  'txt',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);

/** Extension → canonical parser kind (`jpg`/`jpeg` both mean `jpeg`). */
export const EXTENSION_KINDS = Object.freeze({
  pdf: 'pdf',
  docx: 'docx',
  xlsx: 'xlsx',
  csv: 'csv',
  pptx: 'pptx',
  txt: 'txt',
  png: 'png',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  webp: 'webp',
});

/** Parser kinds, used by the parser registry. */
export const PARSER_KINDS = Object.freeze([
  'pdf',
  'docx',
  'xlsx',
  'csv',
  'pptx',
  'txt',
  'jpeg',
  'png',
  'webp',
]);

/** Display labels for file kinds (upload UI + inspector). */
export const FILE_KIND_LABELS = Object.freeze({
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
  csv: 'CSV',
  pptx: 'PowerPoint',
  txt: 'Text',
  png: 'Image',
  jpeg: 'Image',
  webp: 'Image',
});

export const LIMITS = Object.freeze({
  maxProjectsPerUser: 100,
  maxFileNameLength: 255,
  maxFilesPerProject: 200,
});

/**
 * Preview caps for `GET /api/files/:id/content`.
 *
 * The inspector shows excerpts, not the whole extraction: a single document
 * can hold thousands of blocks and the full payload has no business crossing
 * the wire on every open. `stats` always carries the true totals.
 */
export const CONTENT_PREVIEW_LIMITS = Object.freeze({
  textBlocks: 150,
  sections: 50,
  tables: 10,
  tableRows: 50,
  images: 20,
  sheets: 5,
  sheetRows: 50,
  sourceReferences: 200,
});

/**
 * Extraction caps. These bound a single normalized document so one huge
 * file can never blow past MongoDB's document size limit or stall a parser.
 */
export const EXTRACTION_LIMITS = Object.freeze({
  maxTextBlocks: 2000,
  maxTextBlockChars: 5000,
  maxSections: 300,
  maxTables: 100,
  maxTableRows: 500,
  maxTableCols: 60,
  maxImages: 300,
  maxSheets: 50,
  maxSourceReferences: 1500,
  maxMetadataChars: 2000,
});
