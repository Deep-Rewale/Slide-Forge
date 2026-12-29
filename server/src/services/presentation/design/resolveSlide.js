import { effectiveChartType } from '../planEditing.js';
import { ADVANCED_POLICY, DESIGN_CANVAS, PREMIUM_POLICY } from './designRegistry.js';
import { slideDesignSchema, validateSlideDesign } from './designPins.js';
import { designRegistry, sceneAsset } from './experimentalDesigns.js';
import { advance, fitText, inkPt, isNumber, resolveCrop, typeFor, incompatibleOverrides } from './designFit.js';
import { resolvePremiumSlide } from './premium/resolvePremiumSlide.js';
import { resolveAdvancedSlide } from './advanced/resolve.js';

export { resolveCrop, incompatibleOverrides } from './designFit.js';

const pinOf = ({ id, version }) => ({ id, version });
const columnTypes = new Set(['column', 'bar', 'horizontalBar']);
const contentFields = {
  'plot-label': 'chartData', chart: 'chartData', 'alternate-table': 'chartData',
  'ledger-label': 'tableData', table: 'tableData', hero: 'design.asset',
  credit: 'design.asset', footer: 'sourceReferences',
};
const captionColor = (theme) => theme.color.secondary;

function citationText(references) {
  return references.map(({ fileName, label, fileId, refKey }) =>
    `${fileName || fileId} · ${label || refKey}`).join('  |  ');
}

function chartProblem(slide, chart, theme, layout) {
  if (!chart || !chart.categories?.length) return ['MISSING_EVIDENCE', 'No saved chart data; showing the available ledger.'];
  const names = chart.series.map(({ name }) => name);
  const units = new Map(slide.design.evidence.units.map(({ series, unit }) => [series, unit]));
  if (names.some((name) => !units.has(name)) || new Set(names).size !== names.length || names.length !== units.size) {
    return ['UNSPECIFIED_UNITS', 'Series units do not match the saved data. Plot withheld.'];
  }
  if (new Set(units.values()).size > 1) return ['MIXED_UNITS', 'Unlike units: values are listed separately, without a shared scale.'];
  if (!columnTypes.has(effectiveChartType(slide)) || chart.xValues !== undefined) {
    return ['UNSUPPORTED_CHART', 'This fixture supports category bars only. Plot withheld.'];
  }
  const { box } = layout.slots.find(({ name }) => name === 'chart');
  const points = theme.typography.scale[4];
  const estimated = (text) => advance(text, typeFor(theme, 'body', text)) * points;
  const plotWidth = box.w * inkPt * 0.85;
  if (names.length > 2 || chart.categories.length > 8 || chart.categories.some((name) => !name.trim()
    || estimated(name) + 4 > plotWidth / chart.categories.length)
    || (names.length > 1 && names.some((name) => estimated(name) + 21 > plotWidth / names.length))
    || chart.series.some(({ values }) => values.filter(Number.isFinite).length < 2
      || values.some((v) => v !== null && (!Number.isFinite(v) || Math.abs(v) > 100_000 || (v !== 0 && Math.abs(v) < 0.001))))) {
    return ['PLOT_DENSITY', 'Labels or values exceed the readable plot budget. See the ledger.'];
  }
  return null;
}

function chartScale(series) {
  const values = series.flatMap(({ values }) => values).filter(Number.isFinite);
  const lower = Math.min(0, ...values);
  const upper = Math.max(0, ...values);
  const target = (upper - lower || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find((multiple) => multiple * power >= target) * power;
  return {
    min: Number((Math.floor(lower / step) * step).toPrecision(12)),
    max: Number((Math.ceil((upper || (lower === 0 ? 1 : 0)) / step) * step).toPrecision(12)),
    step: Number(step.toPrecision(12)),
  };
}

function valueLedger(chart, evidence) {
  const unitByName = new Map(evidence.units.map(({ series, unit }) => [series, unit]));
  return {
    header: ['Period', ...(chart.xValues ? ['X value (unit unspecified)'] : []),
      ...chart.series.map(({ name }) => `${name} (${unitByName.get(name) ?? 'unit unspecified'})`)],
    rows: chart.categories.map((label, index) => [label,
      ...(chart.xValues ? [String(chart.xValues[index] ?? '—')] : []),
      ...chart.series.map(({ values }) => String(values[index] ?? '—'))]),
  };
}

/** Returns null for legacy slides. Resolved geometry is transient, in inches from top left. */
export function resolveDesignSlide(slide, plan, { pictureAvailable = true, hasPicture = () => pictureAvailable, visualAssets } = {}) {
  if (slide.design === undefined) return null;
  const design = slideDesignSchema.parse(slide.design);
  validateSlideDesign({ ...slide, design }, { addIssue: ({ message }) => { throw new Error(message); } });
  if (design.policy === ADVANCED_POLICY) return resolveAdvancedSlide({ ...slide, design }, plan, hasPicture, visualAssets);
  if (design.policy === PREMIUM_POLICY) return resolvePremiumSlide(slide, plan, design, pictureAvailable);
  const theme = designRegistry.theme(design.theme);
  const requested = designRegistry.layout(design.layout);
  const diagnostics = [];
  const overflowNotes = [];
  function warn(code, message, slot, detail) {
    diagnostics.push({ code, message, ...(slot && { slot }) });
    if (detail !== undefined) overflowNotes.push(`${slot}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
  }

  const chart = slide.chartData;
  const badChart = requested.composition === 'chart-ledger' ? chartProblem(slide, chart, theme, requested) : null;
  const missingPicture = requested.asset === 'pinned-picture' && (!design.asset || !pictureAvailable);
  const layout = badChart || missingPicture ? designRegistry.layout(requested.fallback) : requested;
  if (badChart) warn(...badChart, 'chart');
  if (missingPicture) warn('MISSING_ASSET', 'No pinned image available. Quiet intertitle used.', 'hero');
  const rejectedOverrides = new Set(incompatibleOverrides(slide, layout));
  for (const field of rejectedOverrides) warn('INCOMPATIBLE_OVERRIDE', `${field} placement is outside this layout’s safe region. Saved placement retained.`, field);

  const elements = [];
  const slots = new Map(layout.slots.map((slot) => [slot.name, slot]));
  const groupName = design.evidence ? 'evidence' : 'scene';
  const groupId = `${design.slideId}/${groupName}`;
  const elementId = (name) => `${design.slideId}/${name}`;
  const sources = (slide.sourceReferences ?? []).map(({ fileId, refKey, label, fileName }) =>
    ({ fileId, refKey, ...(label !== undefined && { label }), ...(fileName !== undefined && { fileName }) }));
  function add(name, role, properties) {
    const slot = slots.get(name);
    if (!slot) return;
    const element = {
      id: elementId(name), slot: name, kind: slot.kind, role, box: slot.box, groupId,
      contentRef: role === 'decoration' || role === 'diagnostic' ? null
        : { slideId: design.slideId, field: contentFields[name] ?? name },
      readingOrder: role === 'decoration' || role === 'background' ? null : elements.filter(({ readingOrder }) => readingOrder !== null).length,
      z: elements.length, allowBleed: layout.bleed.includes(name),
      allowedOverlaps: layout.overlaps.flatMap(([a, b]) => a === name ? [elementId(b)] : b === name ? [elementId(a)] : []),
      ...properties,
    };
    elements.push(element);
    return element;
  }

  function text(name, value, role, type, points, floor, color = theme.color.ink, align = 'left') {
    if (!value?.trim()) return;
    const slot = slots.get(name);
    const override = !rejectedOverrides.has(name) && slide.textPlacement?.[name];
    const box = override ? {
      x: override.x * DESIGN_CANVAS.width, y: override.y * DESIGN_CANVAS.height,
      w: override.w * DESIGN_CANVAS.width, h: override.h * DESIGN_CANVAS.height,
    } : slot.box;
    const typography = typeFor(theme, type, value);
    const fit = fitText(value, box, typography, points, floor, theme.typography.lineSpacing);
    if (fit.status === 'overflow') {
      warn(name === 'footer' ? 'HIDDEN_CITATION' : 'TEXT_OVERFLOW', `${name === 'footer' ? 'Citation' : name} cannot fit. Full text is in the slide notes.`, name, value);
    }
    return add(name, role, {
      box, text: value, fit, typography, color, align: override?.align ?? (typography.direction === 'rtl' ? 'right' : align),
      overrideRegion: layout.overrides[name] ?? null,
    });
  }

  function table(name, data) {
    if (!data || !data.rows.length || !data.header.length) {
      warn('MISSING_LEDGER', 'No saved rows for the ledger.', name, data);
      return;
    }
    const box = slots.get(name).box;
    const typography = typeFor(theme, 'evidence', [...data.header, ...data.rows.flat()].join(' '));
    const columnWidth = box.w / data.header.length;
    const headerHeight = 0.47;
    const rowHeight = Math.min(0.36, (box.h - headerHeight) / data.rows.length);
    const points = theme.typography.scale[4];
    const allRows = [data.header, ...data.rows].map((row, index) => row.map((value) => ({
      text: value, align: isNumber(value) ? 'right' : 'left',
      lines: fitText(value, { w: columnWidth - 0.13, h: (index === 0 ? headerHeight : rowHeight) - 0.055 },
        typography, points, points, theme.typography.lineSpacing),
    })));
    if (data.rows.length > layout.density.rows || data.header.length > layout.density.columns
      || allRows.some((row) => row.some(({ lines }) => lines.status === 'overflow'))) {
      warn('LEDGER_OVERFLOW', 'Ledger exceeds the readable cell budget. Full rows are in the slide notes.', name, data);
      return;
    }
    add(name, 'evidence', {
      box: { ...box, h: headerHeight + rowHeight * data.rows.length }, data, rows: allRows,
      columnWidth, rowHeights: [headerHeight, ...data.rows.map(() => rowHeight)], typography, points,
      sourceReferences: data.source ? [data.source] : sources,
      style: { fill: theme.color.field, stripe: theme.table.stripe, ink: theme.color.ink, border: theme.table.border },
    });
  }

  if (layout.asset === 'pinned-picture') {
    const box = slots.get('hero').box;
    add('hero', 'background', {
      asset: { ...sceneAsset, focal: design.asset.focal }, crop: resolveCrop(sceneAsset, design.asset.focal, box),
      continuity: design.continuity ?? null,
    });
    add('headline-band', 'decoration', { style: { fill: theme.color.background } });
    add('credit-band', 'decoration', { style: { fill: theme.color.background } });
  }
  add('accent', 'decoration', { style: { fill: design.evidence ? theme.table.border : theme.color.accent } });
  const [display, heading, , body, evidenceSize, caption] = theme.typography.scale;
  text('title', slide.title, 'headline', 'display', design.evidence ? heading : display, theme.readability.titleFloor);
  text('subtitle', slide.subtitle || (slide.type === 'title' ? plan.subtitle : ''), 'support', 'body',
    body, theme.readability.bodyFloor, captionColor(theme));
  if (design.evidence) {
    const { period, units } = design.evidence;
    if (layout.composition === 'chart-ledger') {
      const series = chart.series;
      const unit = units[0].unit;
      text('plot-label', `${chart.title || series.map(({ name }) => name).join(' / ')} · ${unit} · ${period}`,
        'evidence-label', 'body', body, theme.readability.bodyFloor);
      add('chart', 'evidence', {
        data: chart, sourceReferences: chart.source ? [chart.source] : sources,
        chartType: 'column', unit, scale: chartScale(series), points: evidenceSize,
        plot: { x: 0.12, y: 0.07, w: 0.85, h: series.length > 1 ? 0.70 : 0.79 },
        typography: typeFor(theme, 'body', [...chart.categories, ...series.map(({ name }) => name)].join(' ')),
        style: { fill: theme.color.field, grid: theme.chart.grid, ink: theme.color.ink, series: theme.chart.series.slice(0, series.length) },
      });
    } else if (chart) {
      text('plot-label', `${chart.title || 'Recorded values'} · ${period}`, 'evidence-label', 'body', body, theme.readability.bodyFloor);
      table('alternate-table', valueLedger(chart, design.evidence));
    }
    text('ledger-label', layout.composition === 'chart-ledger' ? 'Evidence ledger' : 'Reconciliation',
      'evidence-label', 'body', body, theme.readability.bodyFloor);
    table('table', slide.tableData);
  } else if (slide.chartData || slide.tableData) {
    warn('UNDISPLAYED_EVIDENCE', 'Saved data has no evidence slot in this composition. See the slide notes.',
      'table', { chart: slide.chartData, table: slide.tableData });
  }
  text('bodyContent', slide.bodyContent, 'support', 'body', body, theme.readability.bodyFloor);
  text('keyPoints', (slide.keyPoints ?? []).map((point) => `• ${point}`).join('\n'), 'support', 'body', body, theme.readability.bodyFloor);
  if (layout.asset === 'pinned-picture') text('credit', sceneAsset.credit, 'credit', 'caption', caption, caption, captionColor(theme), 'right');
  const labels = [citationText(sources)].filter(Boolean);
  for (const origin of [chart?.source, slide.tableData?.source]) {
    if (!origin || sources.some(({ fileId }) => origin.fileId === fileId)) continue;
    const label = `${origin.fileName} · ${origin.grid}`;
    if (!labels.includes(label)) labels.push(label);
  }
  if (labels.length) text('footer', `Source: ${labels.join('  |  ')}`, 'citation', 'caption',
    theme.citation.points, theme.citation.points, captionColor(theme), theme.citation.align);

  const words = [slide.title, slide.subtitle, slide.bodyContent, ...(slide.keyPoints ?? [])].join(' ').trim().split(/\s+/u).length;
  if (words > theme.density.words) warn('CONTENT_DENSITY', `Copy exceeds this layout’s ${theme.density.words}-word budget.`);
  const consequential = diagnostics.filter(({ code }) => code !== 'MISSING_ASSET');
  if (consequential.length) {
    const message = consequential.length > 1 ? `${consequential.length} layout notices · see slide notes`
      : consequential[0].code === 'MIXED_UNITS' ? 'Mixed units · no shared scale' : 'Layout notice · see slide notes';
    text('diagnostic', message, 'diagnostic', 'caption', caption, caption, theme.color.ink);
  }
  return {
    slideId: design.slideId, semanticType: slide.type, canvas: DESIGN_CANVAS, background: theme.color.background,
    theme: pinOf(theme), requestedLayout: pinOf(requested), layout: pinOf(layout), policy: design.policy,
    capabilities: layout.native,
    groups: [{ id: groupId, role: groupName }], elements, sourceReferences: sources,
    fallback: layout === requested ? null : { reason: badChart?.[0] ?? 'MISSING_ASSET', layout: pinOf(layout) },
    diagnostics, overflowNotes,
  };
}
