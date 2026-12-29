import { z } from 'zod';
import { PLANNING_LIMITS } from '../config/constants.js';
import { EDITOR_LIMITS, chartDataSchema, editedPlanSchema, editedSlideSchema, gridSourceSchema,
  planVersionSchema, tableDataSchema } from './planEditingSchemas.js';
import { qualitySourceRevisionSchema } from './qualitySchemas.js';
import { THEME_IDS } from '../services/presentation/pptx/pptxTheme.js';

export const VERSION_LIMITS = Object.freeze({ count: 8, bytes: 512 * 1024, ageDays: 90, pageSize: 4 });
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export const exportJobIdSchema = z.uuid();
const index = z.number().int().nonnegative();
const reference = z.strictObject({
  fileId: objectIdSchema, refKey: z.string().min(1).max(200), fileName: z.string().max(300).optional(),
  label: z.string().max(300).optional(), format: z.enum(['pdf', 'docx', 'xlsx', 'pptx', 'image', 'csv', 'txt']).optional(),
  page: index.optional(), paragraphIndex: index.optional(), slide: index.optional(), elementIndex: index.optional(),
  row: index.optional(), line: index.optional(), sheet: z.string().max(100).optional(), cell: z.string().max(30).optional(),
  textRegion: z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).nullable().optional(),
});
const gridSource = gridSourceSchema.strict().optional();
const snapshotSlide = editedSlideSchema.safeExtend({
  slideNumber: z.number().int().min(1).max(EDITOR_LIMITS.slides),
  sourceReferences: z.array(reference).max(30),
  chartData: chartDataSchema.safeExtend({ source: gridSource }).optional(),
  tableData: tableDataSchema.safeExtend({ source: gridSource }).optional(),
  chartRecommendation: editedSlideSchema.shape.chartRecommendation.unwrap().unwrap().strict().nullable().default(null),
  tableRecommendation: editedSlideSchema.shape.tableRecommendation.unwrap().unwrap().strict().nullable().default(null),
});
const versionPlan = editedPlanSchema.safeExtend({
  estimatedSlideCount: z.number().int().min(1).max(EDITOR_LIMITS.slides),
  slides: z.array(snapshotSlide).min(1).max(EDITOR_LIMITS.slides),
}).refine(({ slides, estimatedSlideCount }) => estimatedSlideCount === slides.length
  && slides.every(({ slideNumber }, slot) => slideNumber === slot + 1), 'Slide count and numbers must match slide order.');

export const versionSchema = z.strictObject({
  id: z.uuid(), schemaVersion: z.literal(1), planVersion: planVersionSchema,
  fingerprint: z.string().regex(/^[a-f\d]{64}$/),
  createdAt: z.iso.datetime(), reason: z.enum(['initial', 'named', 'before-regeneration', 'before-fix', 'before-refinement', 'before-restore', 'before-design']),
  name: z.string().trim().min(1).max(80).nullable(), originatingVersionId: z.uuid().nullable(),
  theme: z.enum(THEME_IDS), plan: versionPlan,
  sourceFiles: z.array(objectIdSchema).max(PLANNING_LIMITS.maxFilesPerPlan),
  sourceRevisions: z.array(qualitySourceRevisionSchema.strict()).max(PLANNING_LIMITS.maxFilesPerPlan),
}).refine(({ sourceFiles, sourceRevisions }) => {
  const sorted = [...new Set(sourceFiles)].sort();
  return sorted.length === sourceFiles.length && sorted.length === sourceRevisions.length
    && sorted.every((id, index) => id === sourceRevisions[index].fileId);
}, 'Source revisions must match the selected source files.');

export const versionParamsSchema = z.strictObject({ presentationId: objectIdSchema, versionId: z.uuid() });
export const versionAssetParamsSchema = versionParamsSchema.extend({ slideNumber: z.coerce.number().int().min(1).max(60) });
export const versionListSchema = z.strictObject({ before: z.uuid().optional() });
export const createVersionSchema = z.strictObject({ planVersion: planVersionSchema, name: z.string().trim().min(1).max(80) });
export const restoreVersionSchema = z.strictObject({ planVersion: planVersionSchema, confirmed: z.literal(true) });
