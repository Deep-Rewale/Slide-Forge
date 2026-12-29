import { z } from 'zod';
import { PLANNING_LIMITS } from '../config/constants.js';
import { planVersionSchema } from './planEditingSchemas.js';
import { qualitySourceRevisionSchema } from './qualitySchemas.js';

export const REFINEMENT_VERSION = '1.0.0';
export const REFINEMENT_LIMITS = Object.freeze({
  promptBytes: 12_000, responseBytes: 2_048, outputTokens: 512, deadlineMs: 45_000,
  maxOptions: 5, titleChars: 96, lifetimeMs: 30 * 60_000,
});
const findingId = z.string().regex(/^ai-[a-f\d]{20}$/);
const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const title = z.string().min(1).max(REFINEMENT_LIMITS.titleChars);
const slideNumber = z.number().int().min(1).max(PLANNING_LIMITS.maxSlides * 2);
const optionId = z.string().regex(/^(?:subtitle|body|bullet-[1-8])$/);
const kind = z.literal('replace-slide-title');
const reason = z.enum(['state-topic', 'surface-takeaway']);

export const refinementCompletionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind, slideNumber, optionId, reason }),
  z.strictObject({ kind: z.literal('no-change') }),
]);

export const refinementOperationSchema = z.strictObject({
  kind, slideNumber, element: z.literal('title'), optionId,
  original: title, proposed: title, excerpt: title, reason,
});

export const refinementProposalSchema = z.strictObject({
  id: z.uuid(), presentationId: objectId, planVersion: planVersionSchema,
  findingId, critiqueAnalyzedAt: z.iso.datetime(), engineVersion: z.literal(REFINEMENT_VERSION),
  sourceRevisions: z.array(qualitySourceRevisionSchema).max(PLANNING_LIMITS.maxFilesPerPlan),
  category: z.literal('headline'),
  operation: refinementOperationSchema,
  checks: z.strictObject({
    exactSlideText: z.literal(true), citationsVerified: z.literal(true), layoutUnchanged: z.literal(true),
    noNewDeterministicFindings: z.literal(true),
  }),
  unresolved: z.array(z.strictObject({ ruleId: z.string().max(100), title: z.string().max(120) })).max(8),
  createdAt: z.iso.datetime(), expiresAt: z.iso.datetime(),
});

export const requestRefinementSchema = z.strictObject({ planVersion: planVersionSchema, critiqueAnalyzedAt: z.iso.datetime(), findingId });
export const applyRefinementSchema = z.strictObject({ planVersion: planVersionSchema, confirmed: z.literal(true) });
export const rejectRefinementSchema = z.strictObject({ planVersion: planVersionSchema });
export const refinementParamsSchema = z.strictObject({ presentationId: objectId, proposalId: z.uuid() });
