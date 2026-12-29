import { z } from 'zod';
import { PLANNING_LIMITS } from '../config/constants.js';
import { constrainBox, EDITABLE_TEXT } from '../services/presentation/planEditing.js';
import { planVersionSchema } from './planEditingSchemas.js';

export const MAX_QUALITY_FIXES = 8;
const findingId = z.string().max(150).regex(/^[a-z-]+:(?:deck|[1-9]\d{0,2}):[1-9]\d{0,3}$/);
const point = z.number().min(0).max(1);

export const fixPlacementSchema = z.strictObject({
  x: point, y: point, w: point.positive(), h: point.positive(),
  align: z.enum(['left', 'center', 'right']),
}).refine((rect) => Object.entries(constrainBox(rect)).every(([key, value]) => value === rect[key]),
  'The box must fit the editable slide area.');

export const qualityFixOperationSchema = z.strictObject({
  kind: z.literal('move-text-to-template'),
  findingId,
  ruleId: z.literal('element-overlap'),
  slideNumber: z.number().int().min(1).max(PLANNING_LIMITS.maxSlides * 2),
  element: z.enum(EDITABLE_TEXT),
  current: fixPlacementSchema,
  proposed: fixPlacementSchema,
  reason: z.string().min(1).max(200),
  improvement: z.string().min(1).max(200),
  limitations: z.string().min(1).max(200),
}).refine(({ current, proposed }) => current.w === proposed.w && current.h === proposed.h
  && current.align === proposed.align && (current.x !== proposed.x || current.y !== proposed.y),
'A text fix can only change horizontal or vertical position.');

export const previewQualityFixesSchema = z.strictObject({
  planVersion: planVersionSchema,
  reportUpdatedAt: z.iso.datetime(),
  findingIds: z.array(findingId).min(1).max(MAX_QUALITY_FIXES)
    .refine((ids) => new Set(ids).size === ids.length, 'Each finding may be selected only once.'),
});

export const applyQualityFixesSchema = previewQualityFixesSchema.extend({
  confirmed: z.literal(true),
  confirmationToken: z.string().regex(/^[a-f0-9]{64}$/),
});
