import { DESIGN_CANVAS } from '../designRegistry.js';
import { approvedPicture, registryFor } from '../designCatalog.js';
import { absolutePlacement, fitText, incompatibleOverrides, resolveCrop, typeFor } from '../designFit.js';
import { literalLedger, plotEvidence, tableEvidence } from './evidence.js';

const roles = {
  title: 'headline', subtitle: 'support', bodyContent: 'support', 'plot-label': 'evidence-label',
  'ledger-label': 'evidence-label', footer: 'citation', credit: 'credit', eyebrow: 'decoration',
  ordinal: 'decoration', diagnostic: 'diagnostic', 'metric-value': 'metric', 'metric-label': 'metric',
};
const epochPin = ({ id, version }) => ({ id, version });
const displayTypes = { display: 0, section: 1, content: 2 };

export function normalizedSources(slide) {
  return (slide.sourceReferences ?? []).map(({ fileId, refKey, fileName, label }) =>
    ({ fileId, refKey, ...(fileName && { fileName }), ...(label && { label }) }));
}

export function sourceLabel(sources, slide) {
  const labels = [];
  for (const source of [slide.chartData?.source, slide.tableData?.source]) {
    if (source) labels.push(`${source.fileName} · ${source.grid}`);
  }
  labels.push(...sources.map(({ fileName, fileId, refKey, label }) => `${fileName || fileId} · ${label || refKey}`));
  return [...new Set(labels)];
}

export function describeMetric(metric) {
  if (!metric) return {};
  const formatted = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 21 }).format(metric.value);
  return {
    'metric-value': metric.unit === '%' ? `${formatted}%` : metric.unit === 'count' ? formatted : `${formatted} ${metric.unit}`,
    'metric-label': [metric.label, metric.unit === 'count' && 'count', metric.period, metric.basis].filter(Boolean).join(' · '),
  };
}

export function typographyProfile(pinned, design) {
  return design.fontProfile === 'portable' ? {
    ...pinned, typography: {
      ...pinned.typography,
      ...Object.fromEntries(['display', 'caption', 'body', 'evidence'].map((role) => {
        const font = pinned.typography[role];
        const { fallback, ...portable } = font;
        return [role, { ...portable, office: fallback ?? font.office }];
      })),
    },
  } : pinned;
}

export function resolvePremiumSlide(slide, plan, design, pictureAvailable) {
  const registry = registryFor(design.policy);
  const theme = typographyProfile(registry.theme(design.theme), design);
  const requested = registry.layout(design.layout);
  const picture = pictureAvailable && approvedPicture(design.policy, design.asset, design.layout.version);
  const sources = normalizedSources(slide);
  const citations = sourceLabel(sources, slide);
  const groupId = `${design.slideId}/content`;
  const makeId = (slot) => `${design.slideId}/${slot}`;
  const points = (slide.keyPoints ?? []).filter((value) => value.trim());
  const copied = [slide.title, slide.subtitle, slide.bodyContent, ...points].filter(Boolean).join(' ');
  const dense = copied.trim().split(/\s+/u).length > theme.density.words;
  const isEvidence = ['chart', 'table', 'appendix'].includes(slide.type);
  const plotSlot = requested.slots.find(({ name }) => name === 'chart');
  const plot = plotSlot && plotEvidence(theme, plotSlot, slide);
  const availableTable = slide.tableData;
  const tableSlot = requested.slots.find(({ name }) => name === 'table');
  const preferredTable = tableSlot && tableEvidence(theme, tableSlot, availableTable, requested.density);
  let fallback;
  if (requested.fallback) {
    if (requested.asset === 'pinned-picture' && !picture) fallback = 'MISSING_ASSET';
    else if (plot?.code) fallback = plot.code;
    else if (tableSlot && availableTable && !preferredTable) fallback = 'LEDGER_OVERFLOW';
    else if (dense) fallback = 'CONTENT_DENSITY';
  }

  function render(layout, reason) {
    const terminal = layout.composition === 'premium-reading';
    const { background, ink, signal, secondary, label, emphasis } = layout.presentation;
    const slots = new Map(layout.slots.map((slot) => [slot.name, slot]));
    const diagnostics = [];
    const overflowNotes = [];
    const elements = [];
    const reserved = new Set(incompatibleOverrides(slide, layout));
    const [, , contentTitle, body, labelPt, caption] = theme.typography.scale;
    let readingOrder = 0;
    function warn(code, message, slot, complete) {
      diagnostics.push({ code, message, ...(slot && { slot }) });
      if (complete !== undefined) overflowNotes.push(`${slot}: ${typeof complete === 'string' ? complete : JSON.stringify(complete)}`);
    }
    if (reason) {
      const messages = {
        MISSING_ASSET: 'No approved image was pinned. A text composition is used.',
        CONTENT_DENSITY: 'The original copy exceeds this composition’s word budget.',
        TEXT_OVERFLOW: 'The preferred composition did not fit. A wider reading layout is used.',
        LEDGER_OVERFLOW: 'The preferred ledger was too dense. A wider layout is used.',
      };
      warn(reason, plot?.code === reason ? plot.message : messages[reason], reason === 'MISSING_ASSET' ? 'hero' : 'title');
    }
    for (const name of reserved) warn('INCOMPATIBLE_OVERRIDE', 'Saved position falls outside the protected layout region.', name);

    function add(slot, role, extra) {
      const { name, kind, box } = slot;
      const decoration = role === 'background' || role === 'decoration';
      const contentField = name.startsWith('point-') ? 'keyPoints'
        : kind === 'chart' ? 'chartData' : name === 'table' ? 'tableData'
          : name === 'alternate-table' ? (slide.chartData ? 'chartData' : 'tableData') : name === 'hero' || name === 'credit' ? 'design.asset'
            : name.startsWith('metric-') ? 'design.metric' : name === 'footer' ? 'sourceReferences' : name;
      elements.push({
        id: makeId(name), slot: name, kind, box, groupId, role, z: elements.length,
        readingOrder: decoration ? null : readingOrder++,
        contentRef: decoration || role === 'diagnostic' ? null : { slideId: design.slideId, field: contentField },
        allowBleed: layout.bleed.includes(name),
        allowedOverlaps: layout.overlaps.flatMap(([a, b]) => a === name ? [makeId(b)] : b === name ? [makeId(a)] : []),
        ...extra,
      });
    }
    const media = slots.get('hero');
    function addPicture() {
      if (media && picture) add(media, layout.bleed.includes('hero') ? 'background' : 'exhibit', {
        asset: picture, crop: resolveCrop(picture, design.asset.focal, media.box), continuity: design.continuity ?? null,
      });
      else if (design.asset && terminal) overflowNotes.push(`Original image retained in plan: ${design.asset.id}@${design.asset.version}.`);
    }
    if (layout.bleed.includes('hero')) addPicture();
    for (const slot of layout.slots.filter(({ kind }) => kind === 'shape')) add(slot, 'decoration', { style: slot.mark });

    function text(name, value, options = {}) {
      if (!value?.trim()) return;
      const slot = slots.get(name);
      if (!slot) {
        if (options.required !== false) warn('TEXT_OVERFLOW', 'This layout has no safe slot. Full content stays in notes.', name, value);
        return;
      }
      const { role = roles[name] ?? 'support', font = 'body', size = body, floor = theme.readability.bodyFloor } = options;
      const override = !reserved.has(name) && slide.textPlacement?.[name];
      const box = override ? absolutePlacement(override) : slot.box;
      const faceRole = slot.faceRole ?? font;
      const typography = typeFor(theme, faceRole, value);
      const spacing = (faceRole === 'display' && theme.typography.displayLeading) || theme.typography.lineSpacing;
      const fit = fitText(value, box, typography, slot.points ?? size, Math.min(slot.points ?? size, floor), spacing);
      if (fit.status === 'overflow') {
        warn(name === 'footer' ? 'HIDDEN_CITATION' : 'TEXT_OVERFLOW', 'Content exceeds the readable area. See the complete text in notes.', name, value);
        return;
      }
      add(slot, role, {
        box, typography, fit, text: value, color: slot.ink ?? options.color ?? ink,
        align: override?.align ?? slot.align ?? (typography.direction === 'rtl' ? 'right' : 'left'),
        overrideRegion: layout.overrides[name] ?? null,
      });
    }
    const index = String(slide.slideNumber).padStart(2, '0');
    text('eyebrow', `${label}  /  ${index}`, { color: slots.get('eyebrow')?.ink ?? signal,
      font: 'evidence', size: labelPt, floor: labelPt, required: false });
    text('ordinal', index, { font: 'display', size: 72, floor: 24, required: false });
    if (slots.has('folio')) text('folio', `—  ${index}`, { color: secondary, font: 'evidence', size: labelPt, floor: labelPt });
    text('title', slide.title, { font: 'display', size: terminal ? contentTitle : theme.typography.scale[displayTypes[emphasis]], floor: 24 });
    text('subtitle', slide.subtitle || (slide.type === 'title' ? plan.subtitle : ''), { color: slots.get('subtitle')?.ink ?? secondary });
    if (!layout.bleed.includes('hero')) addPicture();

    function ledger(name, data, prepared) {
      const slot = slots.get(name);
      if (!slot) return false;
      if (!data) {
        if (slot.required) warn('MISSING_LEDGER', 'No saved rows for the ledger.', name);
        return false;
      }
      const resolved = prepared ?? tableEvidence(theme, slot, data, layout.density);
      if (!resolved) {
        warn('LEDGER_OVERFLOW', 'The full table cannot fit at the evidence type floor. See the complete data in notes.', name, data);
        return false;
      }
      add(slot, 'evidence', { ...resolved, sourceReferences: data.source ? [data.source] : sources });
      return true;
    }

    const shownChart = !terminal && plot && !plot.code;
    if (shownChart) {
      text('plot-label', plot.label, { size: labelPt, floor: 11 });
      add(plotSlot, 'evidence', { ...plot, sourceReferences: slide.chartData.source ? [slide.chartData.source] : sources });
    }
    if (terminal && isEvidence) {
      const chartLedger = slide.type === 'chart' && literalLedger(slide.chartData, design.evidence);
      ledger('alternate-table', chartLedger || availableTable);
      if (chartLedger && availableTable) warn('UNDISPLAYED_EVIDENCE', 'The original supplementary ledger is retained in notes.', 'table', availableTable);
      if (chartLedger) overflowNotes.push(`Original chart title and period: ${slide.chartData.title || 'Untitled'} · ${design.evidence?.period || 'unspecified'}.`);
    } else if (tableSlot) {
      if (availableTable) text('ledger-label', 'Evidence ledger', { size: labelPt, floor: 11, required: false });
      ledger('table', availableTable, preferredTable);
    } else if (availableTable) {
      warn('UNDISPLAYED_EVIDENCE', 'This composition has no ledger slot. Table retained in notes.', 'table', availableTable);
    }
    if (!shownChart && slide.chartData && !(terminal && slide.type === 'chart')) {
      warn('UNDISPLAYED_EVIDENCE', 'This composition has no chart slot. Chart data retained in notes.', 'chart', slide.chartData);
    }

    const metric = describeMetric(design.metric);
    if (design.metric && !slots.has('metric-value')) {
      const metricCopy = [metric['metric-value'], metric['metric-label']].join(' · ');
      if (slots.has('bodyContent') && !slide.bodyContent) text('bodyContent', metricCopy);
      else warn('TEXT_OVERFLOW', 'The supplied measure is preserved in notes.', 'metric', metricCopy);
    } else if (design.metric) {
      text('metric-value', metric['metric-value'], { size: emphasis === 'display' ? 48 : 54, floor: 23, font: 'display', color: signal });
      text('metric-label', metric['metric-label'], { size: body, floor: 14, color: secondary });
    }
    text('bodyContent', slide.bodyContent, slide.type === 'quote' ? { size: 29, floor: 18, font: 'display' } : {});
    const count = layout.slots.filter(({ name }) => name.startsWith('point-')).length;
    points.slice(0, count).forEach((point, position) => {
      const n = position + 1;
      text(`index-${n}`, String(n).padStart(2, '0'), { color: signal, font: 'evidence', size: labelPt,
        floor: labelPt, role: 'decoration', required: false });
      text(`point-${n}`, point);
    });
    if (points.length > count) warn('TEXT_OVERFLOW', 'Further content is retained in notes.', 'keyPoints', points.slice(count));

    if (media && picture) text('credit', picture.credit, { size: caption, floor: caption, color: secondary });
    if (citations.length) {
      overflowNotes.push(`Sources: ${citations.join(' | ')}`);
      const citation = `Source: ${citations[0]}${citations.length > 1 ? ` · +${citations.length - 1} in notes` : ''}`;
      text('footer', citation, { size: caption, floor: caption, color: secondary });
    }
    if (diagnostics.some(({ code }) => code !== 'MISSING_ASSET')) {
      const message = reason === 'MIXED_UNITS' ? 'Mixed units · no shared scale'
        : 'Layout notice · see slide notes';
      text('diagnostic', message, { size: caption, floor: caption, color: secondary });
    }
    return {
      slideId: design.slideId, semanticType: slide.type, policy: design.policy, canvas: DESIGN_CANVAS,
      theme: epochPin(theme), layout: epochPin(layout), requestedLayout: epochPin(requested), capabilities: layout.native,
      background, groups: [{ id: groupId, role: 'content' }], sourceReferences: sources, elements,
      diagnostics, overflowNotes, fallback: reason ? { reason, layout: epochPin(layout) } : null,
    };
  }

  if (!fallback) {
    const scene = render(requested);
    if (!requested.fallback || !scene.diagnostics.some(({ code }) => code === 'TEXT_OVERFLOW')) return scene;
    fallback = 'TEXT_OVERFLOW';
  }
  return render(registry.layout(requested.fallback), fallback);
}
