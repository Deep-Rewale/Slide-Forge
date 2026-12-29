import { z } from 'zod';

export const chartForms = Object.freeze([
  'bar', 'column', 'stacked-bar', 'stacked-column', 'grouped-bar', 'grouped-column',
  'line', 'area', 'pie', 'doughnut', 'scatter', 'combination', 'secondary-axis',
]);
const key = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const label = z.string().trim().min(1).max(70);
const period = z.string().trim().min(1).max(70);
const value = z.number().finite().min(-1e15).max(1e15);
const version = z.literal(1);
const note = z.string().trim().min(1).max(200).optional();
export const visualizationUnit = z.enum(['%', 'count', 'USD', 'EUR', 'hours', 'days']);
const markerDate = z.strictObject({
  value: z.iso.date(),
  basis: z.enum(['actual', 'planned', 'estimated']),
});
const basis = z.enum(['actual', 'target', 'forecast', 'budget']);
const node = z.strictObject({
  id: key, label, detail: note, role: z.enum(['input', 'stage', 'decision', 'output', 'person', 'component', 'fact']).optional(),
  lane: key.optional(), date: markerDate.optional(),
});
const edge = z.strictObject({ id: key, from: key, to: key, label: label.optional() });
const unique = (items) => items.length === new Set(items.map(({ id }) => id)).size;

export const visualizationSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    version, kind: z.literal('chart'), form: z.enum(chartForms),
    x: z.strictObject({ label, unit: visualizationUnit }).optional(),
    whole: z.strictObject({ label, total: z.number().positive().max(1e15) }).optional(),
    seriesBasis: z.array(z.strictObject({ series: label, basis })).min(1).max(4).optional(),
    sharedScope: label.optional(), annotation: note, dataLabels: z.boolean().optional(), highlight: z.int().min(0).max(11).optional(),
  }),
  z.strictObject({
    version, kind: z.literal('diagram'),
    family: z.enum(['horizontal', 'vertical', 'workflow', 'cycle', 'hierarchy', 'timeline', 'roadmap', 'facts']),
    orientation: z.enum(['horizontal', 'vertical']).optional(),
    nodes: z.array(node).min(2).max(8).refine(unique),
    edges: z.array(edge).max(12).refine(unique).default([]),
    lanes: z.array(z.strictObject({ id: key, label })).min(1).max(3).refine(unique).optional(),
  }),
  z.strictObject({
    version, kind: z.literal('funnel'), cohort: label, period,
    nested: z.boolean(), stages: z.array(z.strictObject({ id: key, label, count: z.int().nonnegative().max(1e12) })).min(2).max(6).refine(unique),
  }),
  z.strictObject({
    version, kind: z.literal('bridge'), period, unit: visualizationUnit,
    entries: z.array(z.strictObject({ id: key, label, value, role: z.enum(['opening', 'change', 'closing']) })).min(3).max(7).refine(unique),
  }),
  z.strictObject({
    version, kind: z.literal('kpi'),
    metrics: z.array(z.strictObject({
      id: key, label, value, unit: visualizationUnit, period, basis,
      baseline: z.strictObject({ label, value, unit: visualizationUnit, basis }).optional(),
      calculation: z.literal('actual-minus-baseline').optional(), progress: z.literal('actual-over-target').optional(),
      detail: note,
    })).min(1).max(3).refine(unique),
  }),
  z.strictObject({
    version, kind: z.literal('matrix'), family: z.enum(['swot', 'feature', 'decision', 'priority', 'risk']),
    axes: z.tuple([label, label]).optional(),
    quadrants: z.array(z.strictObject({
      id: z.enum(['strength', 'weakness', 'opportunity', 'threat']), text: label,
    })).length(4).refine(unique).optional(),
  }),
  z.strictObject({
    version, kind: z.literal('table'),
    rows: z.array(z.strictObject({ label, role: z.enum(['group', 'subtotal', 'total', 'status']) }))
      .max(18).refine((rows) => new Set(rows.map(({ label }) => label)).size === rows.length).optional(),
    groupedColumns: z.array(z.strictObject({ label, first: z.int().min(0).max(9), last: z.int().min(0).max(9) }))
      .max(4).refine((groups) => groups.every(({ first, last }, n) => first <= last && (!n || groups[n - 1].last < first))).optional(),
    annotation: note,
  }),
]);

export const usesStructuredFrame = (visual) => Boolean(visual && !['chart', 'table'].includes(visual.kind)
  && !(visual.kind === 'matrix' && visual.family !== 'swot'));
