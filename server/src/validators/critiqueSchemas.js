import { z } from 'zod';
import { PLANNING_LIMITS } from '../config/constants.js';
import { planVersionSchema } from './planEditingSchemas.js';
import { qualitySourceRevisionSchema } from './qualitySchemas.js';

export const CRITIQUE_VERSION = '1.0.0';
export const CRITIQUE_LIMITS = Object.freeze({
  slides: PLANNING_LIMITS.maxSlides * 2,
  slidesPerGroup: 12,
  promptBytes: 24_000,
  responseBytes: 12_000,
  outputTokens: 3_072,
  sourceExcerptsPerSlide: 2,
  findingsPerCall: 5,
  findings: 20,
  deadlineMs: 90_000,
});

export const critiqueTopics = Object.freeze({
  clarity: ['unclear-title', 'ambiguous-explanation', 'jargon', 'semantic-repetition', 'weak-message'],
  narrative: ['flow', 'transition', 'introduction', 'ordering', 'context', 'conclusion'],
  audience: ['complexity', 'tone', 'terminology', 'purpose-fit'],
  visual: ['density', 'hierarchy', 'layout-fit', 'visual-message', 'visual-alternative'],
  data: ['chart-choice', 'chart-description', 'unexplained-values', 'potentially-misleading', 'chart-table-duplication'],
  evidence: ['needs-support', 'citation-relationship', 'possible-discrepancy'],
});
export const critiqueTypes = Object.freeze({
  clarity: 'clarify', narrative: 'restructure', audience: 'adapt-to-audience',
  visual: 'reconsider-layout', data: 'explain-data', evidence: 'review-evidence',
});

const text = (max) => z.string().trim().min(1).max(max);
const slideNumber = z.number().int().min(1).max(200);
const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const locator = z.string().regex(/^[a-z]+[0-9]{1,3}(?:-[a-z]+)?$/).max(24);
const modelFinding = z.strictObject({
  category: z.enum(Object.keys(critiqueTopics)),
  topic: z.enum(Object.values(critiqueTopics).flat()),
  severity: z.enum(['warning', 'info']),
  scope: z.enum(['presentation', 'slide']),
  slideNumber: slideNumber.nullable(),
  title: text(100),
  explanation: text(300),
  suggestion: text(260),
  confidence: z.enum(['limited', 'moderate', 'high']),
  evidenceIds: z.array(locator).min(1).max(3),
  sourceIds: z.array(locator).max(2),
});

export const critiqueCompletionSchema = z.strictObject({
  findings: z.array(modelFinding).max(CRITIQUE_LIMITS.findingsPerCall),
});

const reportFinding = modelFinding.omit({ evidenceIds: true, sourceIds: true }).extend({
  id: z.string().regex(/^ai-[a-f\d]{20}$/),
  origin: z.literal('ai'),
  autoFixable: z.literal(false),
  recommendationType: z.enum(Object.values(critiqueTypes)),
  evidence: z.array(z.strictObject({
    slideNumber,
    field: text(40),
    excerpt: text(180),
  })).min(1).max(3),
  sourceReferences: z.array(z.strictObject({ fileId: objectId, refKey: text(200), label: text(180), fileName: text(260) })).max(2),
});

export const critiqueReportSchema = z.strictObject({
  presentationId: objectId,
  presentationVersion: planVersionSchema,
  sourceRevisions: z.array(qualitySourceRevisionSchema).max(PLANNING_LIMITS.maxFilesPerPlan),
  engineVersion: text(40),
  provider: z.enum(['openai', 'gemini', 'mock']),
  model: text(200),
  analyzedAt: z.iso.datetime(),
  slideCount: z.number().int().min(1).max(CRITIQUE_LIMITS.slides),
  audienceReviewed: z.boolean(),
  findings: z.array(reportFinding).max(CRITIQUE_LIMITS.findings),
}).superRefine(({ findings, audienceReviewed }, ctx) => {
  if (findings.some((finding) => !critiqueTopics[finding.category].includes(finding.topic)
    || critiqueTypes[finding.category] !== finding.recommendationType
    || (finding.scope === 'slide') !== (finding.slideNumber !== null)
    || (finding.category === 'audience' && !audienceReviewed))) {
    ctx.addIssue({ code: 'custom', message: 'The report contains an invalid finding.' });
  }
});

export const requestCritiqueSchema = z.strictObject({ planVersion: planVersionSchema });
