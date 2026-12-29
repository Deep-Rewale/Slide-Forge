import { DESIGN_CANVAS as canvas, containsBox, contrast } from '../designRegistry.js';
import { PLAN_SLIDE_TYPES } from '../../../../config/constants.js';

const precision = (value) => Number(value.toFixed(5));
export const place = (x, y, w, h) => ({ x: precision(x), y: precision(y), w: precision(w), h: precision(h) });
export const native = ['editable-text', 'editable-shape', 'editable-chart-workbook', 'editable-table', 'editable-picture'];
const capability = { text: native[0], shape: native[1], chart: native[2], table: native[3], image: native[4] };
export const mark = (box, fill, geometry = 'rect') => ({ box, mark: { fill, geometry } });
export const field = (box, align, ink, points, faceRole) => ({
  box, ...(align && { align }), ...(ink && { ink }), ...(points && { points }), ...(faceRole && { faceRole }),
});

export function columns(grid) {
  const step = (canvas.width - 2 * grid.side + grid.gap) / grid.columns;
  return (start, span, y, h) => place(grid.side + start * step, y, span * step - grid.gap, h);
}

const intersects = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.0001
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.0001;
function onSolidField(box, mark) {
  if (!mark.mark || !containsBox(box, mark.box)) return false;
  const field = mark.box;
  if (mark.mark.geometry === 'hexagon') {
    const edge = Math.min(field.w, field.h) / 4;
    const center = field.y + field.h / 2;
    const inset = edge * Math.max(Math.abs(box.y - center), Math.abs(box.y + box.h - center)) / (field.h / 2);
    return box.x >= field.x + inset && box.x + box.w <= field.x + field.w - inset;
  }
  if (mark.mark.geometry !== 'ellipse') return mark.mark.geometry === 'rect';
  return [box.x, box.x + box.w].every((x) => [box.y, box.y + box.h].every((y) =>
    ((x - field.x) * 2 / field.w - 1) ** 2 + ((y - field.y) * 2 / field.h - 1) ** 2 <= 1));
}

const roleNames = {
  title: 'Brief', agenda: 'Agenda', section: 'Section', 'executive-summary': 'Summary',
  text: 'Field notes', comparison: 'Comparison', metric: 'Measure', chart: 'Evidence',
  table: 'Ledger', timeline: 'Timeline', process: 'Process', quote: 'Quotation', image: 'Exhibit',
  conclusion: 'Next step', appendix: 'Appendix',
};

export function labels(roles, fallbackLabel = 'Reading copy') {
  return Object.fromEntries(Object.entries({ ...roleNames, ...roles, reading: fallbackLabel }).map(([type, role]) =>
    [type, `${role.toUpperCase()}`]));
}

function makeSlot(name, value, kind = 'text', required = false) {
  return { name, kind, required, ...('box' in value ? value : { box: value }) };
}

function pointSlots(box, count, style, theme, ink) {
  if (!box) return [];
  const horizontal = style === 'columns' || style === 'staggered';
  const gap = horizontal ? theme.grid.gap : 0.055;
  const size = (horizontal ? box.w : box.h) / count;
  return Array.from({ length: count }, (_, index) => {
    const x = horizontal ? box.x + size * index : box.x;
    const offset = style === 'staggered' ? 0.22 * index : 0;
    const y = horizontal ? box.y + offset : box.y + size * index;
    const w = horizontal ? size - gap : box.w;
    const h = horizontal ? box.h - offset : size - gap;
    const base = style === 'plain' ? 0 : horizontal ? 0 : 0.47;
    const top = horizontal ? 0.34 : 0;
    return [
      ...(style === 'plain' ? [] : [makeSlot(`index-${index + 1}`, field(place(x, y, horizontal ? w : 0.36, 0.28), null, ink))]),
      makeSlot(`point-${index + 1}`, field(place(x + base, y + top, w - base, h - top), null, ink)),
    ];
  }).flat();
}

/** Convert theme-authored frames into the only geometry the resolver can consume. */
export function makeLayouts(theme, recipe, version = 1) {
  const versionOf = (id) => ({ id, version });
  const full = (y, h) => columns(theme.grid)(0, theme.grid.columns, y, h);
  const top = theme.grid.top;
  const c = theme.color;
  const evidenceTypes = ['chart', 'table', 'appendix'];
  const evidenceFallback = {
    title: full(top + 0.35, 1.0), eyebrow: full(top, 0.23),
    subtitle: full(top + 1.40, 0.41), 'alternate-table': full(2.38, 2.58),
  };
  const opts = recipe.roles;
  const title = full(top + 0.31, 0.67);
  const headEnd = top + 1.04;
  const footer = full(5.04, 0.32);
  const common = {
    title, eyebrow: full(top, 0.25), subtitle: full(headEnd, 0.28),
    bodyContent: full(1.9, 1.25), pointRegion: full(3.17, 1.72), count: 3,
  };
  // Two slow-reading columns, or a plain full ledger for unsupported plots.
  const terminal = {
    title: full(top + 0.32, 1.16), eyebrow: full(top, 0.23), subtitle: full(top + 1.51, 0.42),
    bodyContent: place(theme.grid.side, 2.40, (10 - 2 * theme.grid.side) * 0.53, 2.45),
    pointRegion: place(5.49, 2.40, 10 - 5.49 - theme.grid.side, 2.48), count: 5,
  };
  const rows = {
    ...common, bodyContent: full(1.9, 0.57), pointRegion: full(2.55, 2.36), count: 4, order: 'rows',
  };
  const linked = {
    ...common, bodyContent: full(1.9, 0.68), pointRegion: full(2.79, 1.98), count: 3, order: 'columns',
  };
  const byType = {
    title: {}, section: {}, 'executive-summary': {}, text: {}, conclusion: {}, image: {},
    agenda: rows, comparison: { ...linked, count: 2 }, timeline: rows, process: linked,
    metric: { ...common, bodyContent: full(4.13, 0.67), pointRegion: null,
      metric: full(2.23, 1.12), metricLabel: full(3.56, 0.47) },
    chart: { ...common, bodyContent: null, pointRegion: null,
      'plot-label': full(1.83, 0.31), chart: full(2.20, 2.71) },
    table: { ...common, bodyContent: null, pointRegion: null, table: full(1.94, 2.94) },
    quote: { ...common, subtitle: full(4.14, 0.50), bodyContent: full(2.18, 1.75), pointRegion: null },
    appendix: { ...common, bodyContent: full(1.92, 0.51), pointRegion: null, table: full(2.48, 2.44) },
  };

  function layout(type, fallback = false) {
    const fallbackEvidence = type === 'evidence-reading';
    const config = fallback
      ? (fallbackEvidence ? evidenceFallback : { ...terminal, ...recipe.reading })
      : { ...common, ...byType[type], ...opts[type] };
    const background = config.background ?? c.background;
    const ink = config.ink ?? c.ink;
    const safe = (value) => contrast(value, background) >= 4.5 ? value : ink;
    const slots = [
      ...(config.marks ?? []).map((item, index) => makeSlot(`mark-${index + 1}`, item, 'shape')),
      ...(config.hero ? [makeSlot('hero', config.hero, 'image', type === 'image' || Boolean(config.requireHero))] : []),
      ...['eyebrow', 'folio', 'ordinal', 'title', 'subtitle', 'bodyContent', 'plot-label', 'ledger-label', 'credit']
        .flatMap((name) => config[name] ? [makeSlot(name, config[name], 'text', name === 'title')] : []),
      ...(config.metric ? [makeSlot('metric-value', config.metric), makeSlot('metric-label', config.metricLabel)] : []),
      ...pointSlots(config.pointRegion, config.count, config.order ?? 'plain', theme, config.pointInk),
      ...['chart', 'table', 'alternate-table'].flatMap((name) => config[name]
        ? [makeSlot(name, config[name], name === 'chart' ? 'chart' : 'table', ['chart', 'table'].includes(type) && name === type)] : []),
      makeSlot('footer', config.footer ?? footer),
      makeSlot('diagnostic', full(5.39, 0.20)),
    ];
    const frames = new Map(slots.map((slot) => [slot.name, slot]));
    const overlaps = (config.overlaps ?? []).map(([a, b]) => {
      const first = frames.get(a);
      const second = frames.get(b);
      if (!first || !second || !intersects(first.box, second.box)) throw new Error(`${theme.id}/${type}: invalid overlay (${a}, ${b}).`);
      return [a, b];
    });
    for (const slot of slots) {
      if (slot.kind !== 'text') continue;
      const backgroundMark = slots.findLast((mark) => onSolidField(slot.box, mark)
        && overlaps.some(([a, b]) => a === mark.name && b === slot.name));
      if (contrast(slot.ink ?? ink, backgroundMark?.mark.fill ?? background) < 4.5) {
        throw new Error(`${theme.id}/${type}: insufficient contrast for ${slot.name}.`);
      }
    }
    const overrides = Object.fromEntries(slots.filter(({ name }) => ['title', 'subtitle', 'bodyContent'].includes(name))
      .map(({ name, box }) => [name, config.override?.[name] ?? box]));
    return {
      ...versionOf(`${theme.id}-${type}`),
      composition: fallback ? 'premium-reading' : 'premium',
      types: fallback ? (fallbackEvidence ? evidenceTypes : PLAN_SLIDE_TYPES.filter((item) => !evidenceTypes.includes(item))) : [type],
      slots, overrides, overlaps, bleed: config.bleed ? ['hero'] : [],
      asset: config.hero && (type === 'image' || config.requireHero) ? 'pinned-picture' : 'none',
      gridColumns: theme.grid.columns, density: { rows: theme.density.rows, columns: theme.density.columns },
      fallback: fallback ? null : versionOf(`${theme.id}-${evidenceTypes.includes(type) ? 'evidence-reading' : 'reading'}`),
      native: native.filter((requirement) => slots.some(({ kind }) => capability[kind] === requirement)),
      presentation: {
        background, ink, secondary: safe(config.secondary ?? c.secondary), signal: safe(config.signal ?? c.accent),
        label: recipe.labels[fallback ? 'reading' : type],
        emphasis: type === 'title' || type === 'conclusion' ? 'display' : type === 'section' ? 'section' : 'content',
        density: theme.density.words,
        treatment: fallback ? 'fallback' : Object.hasOwn(opts, type) ? 'theme-specific' : 'shared',
      },
    };
  }
  return [...PLAN_SLIDE_TYPES.map((type) => layout(type)), layout('reading', true), layout('evidence-reading', true)];
}
