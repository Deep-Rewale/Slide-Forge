import { z } from 'zod';
import { PLAN_SLIDE_TYPES } from '../../../config/constants.js';
import { SLIDE } from '../pptx/pptxLayoutEngine.js';

const { width: SLIDE_W, height: SLIDE_H } = SLIDE;

export const DESIGN_POLICY = 'stage-c.1';
export const PREMIUM_POLICY = 'stage-d.1';
export const ADVANCED_POLICY = 'stage-e.1';
export const DESIGN_CANVAS = Object.freeze({ width: SLIDE_W, height: SLIDE_H, unit: 'in' });
const id = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
export const versionPin = z.strictObject({ id, version: z.number().int().positive().max(1000) });
const color = z.string().regex(/^[0-9A-F]{6}$/);
const dimension = z.number().finite().positive().max(10);
const point = z.number().finite().min(0).max(10);
const pt = z.number().int().min(10).max(72);
const face = z.string().min(1).max(50);
const font = z.strictObject({
  preferred: face, office: face, weight: z.union([z.literal(400), z.literal(700)]), fallback: face.optional(),
});
const grid = z.strictObject({
  columns: z.number().int().min(1).max(16), bands: z.literal(6).optional(), side: dimension, top: dimension, bottom: dimension, gap: dimension,
}).refine(({ columns, side, top, bottom, gap }) => 2 * side + (columns - 1) * gap < SLIDE_W && top + bottom < SLIDE_H);
const elementKind = z.enum(['text', 'shape', 'chart', 'table', 'image']);
const native = z.enum(['editable-text', 'editable-shape', 'editable-chart-workbook', 'editable-table', 'editable-picture']);
const size = z.strictObject({ rows: z.number().int().min(1).max(18), columns: z.number().int().min(1).max(10) });
const slot = z.enum(['title', 'subtitle', 'bodyContent', 'keyPoints', 'plot-label', 'chart', 'table',
  'alternate-table', 'ledger-label', 'hero', 'headline-band', 'credit-band', 'accent', 'credit', 'footer', 'diagnostic']);
const rect = z.strictObject({ x: point, y: point, w: dimension, h: dimension }).refine((r) =>
  r.x + r.w <= SLIDE_W + 1e-8 && r.y + r.h <= SLIDE_H + 1e-8, 'Box must fit on the design canvas.');
const unique = (values) => new Set(values).size === values.length;
const key = ({ id: name, version }) => `${name}@${version}`;

function luminance(value) {
  const linear = [0, 2, 4].map((offset) => {
    const channel = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
export function contrast(first, second) {
  const light = luminance(first);
  const dark = luminance(second);
  return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
}

export const themePackageSchema = versionPin.extend({
  displayName: face, purpose: z.string().min(1).max(200),
  color: z.strictObject({ background: color, ink: color, accent: color, secondary: color, field: color, negative: color.optional() }),
  typography: z.strictObject({
    display: font, body: font, caption: font, evidence: font,
    scriptFallback: z.strictObject({ cjk: face, japanese: face, korean: face, rtl: face, devanagari: face }),
    scale: z.tuple([pt, pt, pt, pt, pt, pt]), lineSpacing: z.number().min(1).max(1.8),
    displayLeading: z.number().min(1).max(1.3).optional(),
  }),
  spacing: z.tuple([dimension, dimension, dimension, dimension]),
  grid,
  background: z.enum(['solid', 'solid-or-scene']),
  preferences: z.array(versionPin).min(1),
  chart: z.strictObject({ grid: color, series: z.array(color).min(1).max(4) }),
  table: z.strictObject({ border: color, stripe: color }),
  diagram: z.strictObject({ rule: color, weight: z.number().positive().max(4) }),
  image: z.strictObject({ treatment: z.enum(['none', 'edge-cover', 'inset-cover']), max: z.number().int().min(0).max(1) }),
  citation: z.strictObject({ points: pt, align: z.enum(['left', 'right']) }),
  density: size.extend({ words: z.number().int().positive().max(150) }),
  readability: z.strictObject({ bodyFloor: pt, titleFloor: pt, contrast: z.literal(4.5), graphicalContrast: z.literal(3) }),
  capabilities: z.array(native).min(1),
}).superRefine((theme, ctx) => {
  const { background, ink, secondary, field } = theme.color;
  const { contrast: textTarget, graphicalContrast } = theme.readability;
  if ([contrast(ink, background), contrast(secondary, background), contrast(ink, field),
    contrast(ink, theme.table.stripe)].some((ratio) => ratio < textTarget)) {
    ctx.addIssue({ code: 'custom', path: ['color'], message: 'Text tokens must pass their solid-surface contrast targets.' });
  }
  if (theme.chart.series.some((series) => contrast(series, field) < graphicalContrast)) {
    ctx.addIssue({ code: 'custom', path: ['chart', 'series'], message: 'Chart series must contrast with the plot field.' });
  }
});

const slotName = z.union([slot, z.string().regex(/^(?:folio|ordinal|eyebrow|metric-value|metric-label|point-\d{1,2}|index-\d{1,2}|mark-\d{1,2}|flow|sequence|metrics|hero-secondary|credit-secondary|region-[1-3])$/)]);
export const layoutPackageSchema = versionPin.extend({
  composition: z.enum(['chart-ledger', 'value-ledgers', 'photo-reveal', 'intertitle', 'premium', 'premium-reading', 'advanced']),
  types: z.array(z.enum(PLAN_SLIDE_TYPES)).min(1),
  gridColumns: z.number().int().min(1).max(16),
  slots: z.array(z.strictObject({
    name: slotName, required: z.boolean(), kind: elementKind, box: rect,
    align: z.enum(['left', 'center', 'right']).optional(),
    ink: color.optional(),
    points: z.number().int().min(10).max(86).optional(),
    faceRole: z.enum(['display', 'body', 'evidence', 'caption']).optional(),
    mark: z.strictObject({ fill: color, geometry: z.enum(['rect', 'ellipse', 'line', 'triangle', 'diamond', 'hexagon']) }).optional(),
  })).min(1),
  overrides: z.partialRecord(z.enum(['title', 'subtitle', 'bodyContent']), rect),
  overlaps: z.array(z.tuple([slotName, slotName])),
  bleed: z.array(slotName),
  asset: z.enum(['none', 'pinned-picture']),
  density: size,
  fallback: versionPin.nullable(),
  native: z.array(native).min(1),
  presentation: z.strictObject({
    background: color, ink: color, secondary: color, signal: color,
    label: z.string().min(1).max(40), emphasis: z.enum(['display', 'section', 'content']),
    density: z.number().int().positive().max(150),
    treatment: z.enum(['theme-specific', 'shared', 'fallback']),
  }).optional(),
  advanced: z.strictObject({
    family: id, rhythm: id, requirements: z.array(z.enum(['short-title', 'body', 'regions', 'three-regions', 'picture',
      'second-picture', 'table', 'case-roles', 'pair-roles', 'decision-roles', 'matrix', 'metric', 'metric-group',
      'chart', 'short-sequence', 'ledger'])),
    sequence: z.enum(['horizontal', 'vertical', 'alternating']).optional(),
    sequenceInk: color.optional(),
    twoSeries: z.tuple([color, color]).optional(),
    alternate: z.array(z.array(slotName).min(2)).optional(),
  }).optional(),
}).superRefine((layout, ctx) => {
  const names = layout.slots.map(({ name }) => name);
  const issue = (message) => ctx.addIssue({ code: 'custom', message });
  if (!unique(names) || !unique(layout.types) || layout.slots.find(({ name }) => name === 'title')?.required !== true) {
    issue('Slots and slide types must be unique and include a required title.');
  }
  if ([...layout.overlaps.flat(), ...layout.bleed, ...Object.keys(layout.overrides)].some((name) => !names.includes(name))) {
    issue('Slot permissions must reference declared slots.');
  }
  if (layout.bleed.some((name) => layout.slots.find((entry) => entry.name === name)?.kind !== 'image')) {
    issue('Only a picture can bleed.');
  }
  if ((layout.asset === 'pinned-picture') !== layout.slots.some(({ kind, required }) => kind === 'image' && required)) {
    issue('The asset requirement must agree with the picture slot.');
  }
  if (Boolean(layout.advanced) !== (layout.composition === 'advanced')) issue('Composition metadata belongs to an advanced layout.');
  if (layout.composition.startsWith('premium') || layout.composition === 'advanced') {
    const presentation = layout.presentation;
    if (!presentation || [presentation.ink, presentation.secondary, presentation.signal]
      .some((ink) => contrast(ink, presentation.background) < 4.5)) issue('Premium slide text must contrast with its surface.');
    if (layout.slots.some(({ mark, kind }) => Boolean(mark) !== (kind === 'shape'))) issue('Premium decoration requires a typed shape.');
    if (layout.composition !== 'advanced' && (layout.composition === 'premium') !== Boolean(layout.fallback)) {
      issue('Premium layouts must terminate in a reading fallback.');
    }
    if (layout.advanced?.alternate?.flat().some((name) => !names.includes(name))) issue('Alternates must reference declared slots.');
    return;
  }
  if (layout.presentation || layout.slots.some(({ name, align, mark, ink, points, faceRole }) =>
    !slot.safeParse(name).success || align || mark || ink || points || faceRole)) {
    issue('Published Stage C layouts cannot carry premium slots or styling.');
  }
  const requiredSlot = { 'chart-ledger': 'chart', 'value-ledgers': 'alternate-table', 'photo-reveal': 'hero', intertitle: 'title' }[layout.composition];
  const requiredKind = { chart: 'chart', 'alternate-table': 'table', hero: 'image', title: 'text' }[requiredSlot];
  if (!layout.slots.some(({ name, kind, required }) => name === requiredSlot && kind === requiredKind && required)) {
    issue('The composition is missing a required content slot.');
  }
  if (['chart-ledger', 'photo-reveal'].includes(layout.composition) !== Boolean(layout.fallback)) {
    issue('A chart or picture composition requires a safe terminal variant.');
  }
});

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function indexPackages(schema, records) {
  const entries = records.map((record) => freeze(schema.parse(record)));
  if (!unique(entries.map(key))) throw new Error('A published design version was registered twice.');
  return new Map(entries.map((record) => [key(record), record]));
}

const fits = (inner, outer) => inner.x >= outer.x - 1e-8 && inner.y >= outer.y - 1e-8
  && inner.x + inner.w <= outer.x + outer.w + 1e-8 && inner.y + inner.h <= outer.y + outer.h + 1e-8;
export { fits as containsBox };

export function createDesignRegistry({ themes, layouts }) {
  const themeIndex = indexPackages(themePackageSchema, themes);
  const layoutIndex = indexPackages(layoutPackageSchema, layouts);
  for (const layout of layoutIndex.values()) {
    if (!layout.fallback) continue;
    const fallback = layoutIndex.get(key(layout.fallback));
    const expected = { 'chart-ledger': 'value-ledgers', 'photo-reveal': 'intertitle', premium: 'premium-reading',
      advanced: 'advanced' }[layout.composition];
    if (!fallback || fallback.composition !== expected || !layout.types.every((type) => fallback.types.includes(type))) {
      throw new Error(`Invalid fallback for ${key(layout)}.`);
    }
    if (layout.advanced) {
      const visited = new Set([key(layout)]);
      for (let current = fallback; current; current = current.fallback && layoutIndex.get(key(current.fallback))) {
        if (visited.has(key(current))) throw new Error(`Circular fallback for ${key(layout)}.`);
        visited.add(key(current));
      }
    }
  }
  for (const theme of themeIndex.values()) {
    for (const pin of theme.preferences) {
      const layout = layoutIndex.get(key(pin));
      if (!layout || layout.gridColumns !== theme.grid.columns || layout.native.some((capability) => !theme.capabilities.includes(capability))
        || layout.fallback && !theme.preferences.some((preferred) => key(preferred) === key(layout.fallback))) {
        throw new Error(`Unsupported layout ${key(pin)} for ${key(theme)}.`);
      }
    }
  }
  return Object.freeze({
    theme: (pin) => themeIndex.get(key(pin)),
    layout: (pin) => layoutIndex.get(key(pin)),
    supports: (theme, layout, type) => Boolean(
      themeIndex.get(key(theme))?.preferences.some((pin) => key(pin) === key(layout))
      && layoutIndex.get(key(layout))?.types.includes(type)),
  });
}
