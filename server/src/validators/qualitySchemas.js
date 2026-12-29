import { z } from 'zod';
import { planVersionSchema } from './planEditingSchemas.js';
import { QUALITY_CATEGORIES, QUALITY_RULES, QUALITY_SEVERITIES, QUALITY_THRESHOLDS } from '../services/presentation/quality/qualityRules.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const count = z.number().int().nonnegative();
const category = z.enum(QUALITY_CATEGORIES);
const severity = z.enum(QUALITY_SEVERITIES);
const date = z.iso.datetime();
const evidenceAtom = z.union([z.number().finite(), z.string().max(100), z.boolean(), z.null()]);

export const qualitySourceRevisionSchema = z.object({
  fileId: objectId,
  documentId: objectId.nullable(),
  processingRevision: count.nullable(),
  updatedAt: date.nullable(),
}).strict();

export const qualityFindingSchema = z.object({
  id: z.string().max(150),
  severity,
  category,
  issueType: z.enum(Object.keys(QUALITY_RULES)),
  slideNumber: z.number().int().positive().nullable(),
  title: z.string().max(120),
  description: z.string().max(400),
  recommendation: z.string().max(400),
  autoFixable: z.boolean(),
  evidence: z.record(z.string(), z.union([evidenceAtom, z.array(evidenceAtom).max(60)])),
}).strict();

export const presentationQualityReportSchema = z.object({
  presentationId: objectId,
  presentationVersion: planVersionSchema,
  sourceRevisions: z.array(qualitySourceRevisionSchema),
  analysisVersion: z.string().min(1).max(80),
  findings: z.array(qualityFindingSchema).max(QUALITY_THRESHOLDS.maxFindings),
  pictureReuse: z.array(z.array(z.number().int().positive()).min(3).max(120)).max(12).optional(),
  summary: z.object({
    slideCount: count,
    total: count,
    omitted: count,
    severityCounts: z.record(severity, count),
    categoryCounts: z.record(category, count),
  }).strict(),
  createdAt: date,
  updatedAt: date,
  status: z.literal('complete'),
}).strict();
