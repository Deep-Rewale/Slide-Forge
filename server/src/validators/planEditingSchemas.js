import { z } from 'zod';
import env from '../config/env.js';
import { PLAN_SLIDE_TYPES, PLANNING_LIMITS } from '../config/constants.js';
import { presentationPlanSchema } from '../services/ai/schemas/presentationPlanSchema.js';
import { THEME_IDS } from '../services/presentation/pptx/pptxTheme.js';
import { constrainBox, EDITABLE_TEXT } from '../services/presentation/planEditing.js';
import { SUPPORTED_CHART_TYPES } from '../services/presentation/pptx/elements/chartElement.js';
import { slideDesignSchema, validateDesignIdentities, validateSlideDesign } from '../services/presentation/design/designPins.js';

const baseSlide = presentationPlanSchema.shape.slides.element;
export const citationPair = baseSlide.shape.sourceReferences.unwrap().element;
const chartRecommendation = z.object({
  chartType: z.enum(SUPPORTED_CHART_TYPES),
  description: z.string().min(1).max(500),
}).nullable().default(null);

const point = z.number().min(0).max(1);
const placement = z.object({
  x: point, y: point, w: point, h: point,
  align: z.enum(['left', 'center', 'right']).default('left'),
}).strict();
export const textPlacementSchema = z.partialRecord(z.enum(EDITABLE_TEXT), placement);
export function normalizeLegacyPlacement(slide) {
  if (slide.design || !slide.textPlacement) return slide;
  return { ...slide, textPlacement: Object.fromEntries(Object.entries(slide.textPlacement).map(([field, value]) =>
    [field, { ...constrainBox(value), align: value.align }])) };
}

export const gridSourceSchema = z.object({
  fileId: z.string().regex(/^[a-f\d]{24}$/i),
  fileName: z.string().max(300),
  grid: z.string().max(300),
  kind: z.enum(['sheet', 'table']),
});
const numericCell = z.number().finite().min(-1e100).max(1e100).nullable();
export const chartDataSchema = z.object({
  title: z.string().max(150).default(''),
  categories: z.array(z.string().max(100)).min(2).max(12),
  series: z.array(z.object({
    name: z.string().max(100),
    values: z.array(numericCell).max(12),
  }).strict()).min(1).max(4),
  xValues: z.array(numericCell).max(12).optional(),
  source: gridSourceSchema.optional(),
}).strict().refine(({ categories, series, xValues }) =>
  series.every(({ values }) => values.length === categories.length)
  && (!xValues || xValues.length === categories.length), 'Chart labels and values must have the same length.');

export const EDITOR_LIMITS = Object.freeze({
  slides: Math.min(env.generation.maxSlidesPerPresentation, PLANNING_LIMITS.maxSlides * 2),
  tableRows: Math.min(env.generation.maxTableRowsPerSlide, 18),
  tableColumns: Math.min(env.generation.maxTableColumnsPerSlide, 10),
});

const cells = z.array(z.string().max(200)).min(1).max(EDITOR_LIMITS.tableColumns);
export const tableDataSchema = z.object({
  header: cells,
  rows: z.array(cells).max(EDITOR_LIMITS.tableRows),
  source: gridSourceSchema.optional(),
}).strict().refine(({ header, rows }) =>
  rows.every((row) => row.length === header.length), 'Table rows must match the header width.');

export const editedSlideSchema = baseSlide.extend({
  type: z.enum(PLAN_SLIDE_TYPES),
  title: z.string().min(1).max(300).refine((title) => Boolean(title.trim()), 'Enter a slide title.'),
  chartRecommendation,
  chartData: chartDataSchema.optional(),
  tableData: tableDataSchema.optional(),
  textPlacement: textPlacementSchema.optional(),
  design: slideDesignSchema.optional(),
}).strict().overwrite(normalizeLegacyPlacement);

export const editedPlanSchema = presentationPlanSchema.extend({
  title: z.string().max(200).refine((title) => Boolean(title.trim()), 'Enter a presentation title.'),
  slides: z.array(editedSlideSchema).min(1).max(EDITOR_LIMITS.slides),
}).strict().superRefine((plan, ctx) => {
  validateDesignIdentities(plan, ctx);
  plan.slides.forEach((slide, index) => validateSlideDesign(slide, {
    addIssue: (issue) => ctx.addIssue({ ...issue, path: ['slides', index, ...issue.path] }),
  }));
});
export const editorThemeSchema = z.enum(THEME_IDS);
export const planVersionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const slideAssetsSchema = z.object({
  sourceReferences: z.array(citationPair).max(30).default([]),
  chartType: z.enum(SUPPORTED_CHART_TYPES).optional(),
  kind: z.enum(['chart', 'table', 'image']),
}).strict();
export const reviseSlideSchema = z.object({
  planVersion: planVersionSchema,
  instruction: z.string().trim().max(500).default(''),
}).strict();
export const editorSlideParams = z.object({
  presentationId: z.string().regex(/^[a-f\d]{24}$/i),
  slideNumber: z.coerce.number().int().min(1).max(PLANNING_LIMITS.maxSlides * 2),
});

// Same AI slide type and citation schemas; only editable prose is suggested.
export const slideSuggestionSchema = baseSlide.pick({
  title: true, subtitle: true, keyPoints: true, bodyContent: true,
  speakerNotes: true, sourceReferences: true,
});
