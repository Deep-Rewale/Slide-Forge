import { z } from 'zod';
import { PLANNING_LIMITS } from '../config/constants.js';
import { editedPlanSchema, editorThemeSchema, planVersionSchema } from './planEditingSchemas.js';
import { designRequestSchema } from '../services/presentation/designIntelligence/contract.js';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

/** POST /api/projects/:projectId/presentation-plan */
export const createPlanSchema = z.object({
  fileIds: z
    .array(z.string().regex(objectIdPattern, 'Invalid file id'))
    .min(1, 'Select at least one source file')
    .max(PLANNING_LIMITS.maxFilesPerPlan, `At most ${PLANNING_LIMITS.maxFilesPerPlan} files per plan`),
  objective: z.string().max(500).optional(),
  audience: z.string().max(300).optional(),
  slideCount: z.coerce
    .number()
    .int()
    .min(PLANNING_LIMITS.minSlides, `At least ${PLANNING_LIMITS.minSlides} slides`)
    .max(PLANNING_LIMITS.maxSlides, `At most ${PLANNING_LIMITS.maxSlides} slides`)
    .optional(),
  title: z.string().min(1).max(200).optional(),
  design: designRequestSchema.optional(),
});

/** `/api/presentations/:presentationId[...]` */
export const presentationIdParamSchema = z.object({
  presentationId: z.string().regex(objectIdPattern, 'Invalid presentation id'),
});

/** PATCH /api/presentations/:presentationId */
export const updatePresentationSchema = z
  .object({
    title: z.string().min(1).max(200).optional(),
    objective: z.string().max(500).optional(),
    audience: z.string().max(300).optional(),
    presentationPlan: editedPlanSchema.optional(),
    theme: editorThemeSchema.optional(),
    planVersion: planVersionSchema.optional(),
  })
  .strict()
  .refine(({ planVersion, ...patch }) => Object.keys(patch).length > 0, {
    message: 'Provide at least one field to update',
  })
  .refine((patch) => !(patch.presentationPlan || patch.theme) || patch.planVersion !== undefined, {
    path: ['planVersion'],
    message: 'Include the version you edited.',
  });

export const generateSchema = z.object({ planVersion: planVersionSchema.optional() }).strict().optional();

/**
 * POST /api/presentations/:presentationId/regenerate — an empty body is
 * fine (the stored brief is reused); provided fields override it.
 */
export const regenerateSchema = z
  .object({
    objective: z.string().max(500).optional(),
    audience: z.string().max(300).optional(),
    slideCount: z.coerce
      .number()
      .int()
      .min(PLANNING_LIMITS.minSlides)
      .max(PLANNING_LIMITS.maxSlides)
      .optional(),
  })
  .strict()
  .optional();
