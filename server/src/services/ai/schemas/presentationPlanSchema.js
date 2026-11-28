import { z } from 'zod';
import { PLAN_SLIDE_TYPES, PLANNING_LIMITS } from '../../../config/constants.js';

/**
 * PresentationPlan schema — THE artifact of Phase 3. Phase 4 consumes this
 * (and only this) to render the PPTX, so the shape is closed:
 *
 *   - `type` is restricted to the controlled PLAN_SLIDE_TYPES enum — the
 *     model may never invent a slide type.
 *   - every slide numbers from 1 and carries its own source references.
 *   - citations are `{ fileId, refKey }` pairs copied from the catalog we
 *     supplied; the service resolves them to full, human-labelled
 *     references and discards anything unresolvable (marking the claim
 *     uncertain), so a fabricated reference can never reach the plan.
 *
 * Versioned: bump when the shape changes.
 */
export const PRESENTATION_PLAN_SCHEMA_VERSION = '1.0.0';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const citation = z.object({
  fileId: z.string().regex(objectIdPattern, 'Unknown file id'),
  refKey: z.string().min(1).max(200),
});

const slideSchema = z.object({
  slideNumber: z.coerce.number().int().min(1).max(200),
  type: z.enum(PLAN_SLIDE_TYPES),
  title: z.string().min(1).max(300),
  subtitle: z.string().max(500).default(''),
  keyPoints: z.array(z.string().min(1).max(500)).max(12).default([]),
  bodyContent: z.string().max(4000).default(''),
  visualRecommendation: z.string().max(500).default(''),
  chartRecommendation: z
    .object({
      chartType: z.enum(['bar', 'line', 'pie', 'area', 'scatter']),
      description: z.string().min(1).max(500),
    })
    .nullable()
    .default(null),
  tableRecommendation: z
    .object({
      description: z.string().min(1).max(500),
      columns: z.array(z.string().min(1).max(200)).max(20).default([]),
    })
    .nullable()
    .default(null),
  sourceReferences: z.array(citation).max(30).default([]),
  speakerNotes: z.string().max(4000).default(''),
});

export const presentationPlanSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(300).default(''),
  objective: z.string().max(500).default(''),
  audience: z.string().max(300).default(''),
  estimatedSlideCount: z.coerce
    .number()
    .int()
    .min(1)
    .max(PLANNING_LIMITS.maxSlides * 2),
  themeHints: z.array(z.string().min(1).max(200)).max(10).default([]),
  slides: z
    .array(slideSchema)
    .min(1)
    .max(PLANNING_LIMITS.maxSlides * 2),
});

export default presentationPlanSchema;
