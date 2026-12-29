import { DESIGN_CANVAS } from '../designRegistry.js';
import { absolutePlacement, fitText, incompatibleOverrides, inkPt, resolveCrop, typeFor } from '../designFit.js';
import { describeMetric, normalizedSources, sourceLabel } from '../premium/resolvePremiumSlide.js';
import { literalLedger, plotEvidence, tableEvidence } from '../premium/evidence.js';
import { chartLedger, resolveChart } from '../visualization/charts.js';
import { structuredLedger, structuredVisualization } from '../visualization/structured.js';
import { locatorLabel, placeOwnedPicture } from '../ownedPictures.js';
import { compositionPalette, flowSpacing } from '../designCustomization.js';

const pos = (x, y, w, h) => ({ x, y, w, h });
const pin = ({ id, version }) => ({ id, version });
const captionFor = (art, label) => label ? `${label}\n${art.credit}` : art.credit;
const sectionFolio = {
  'executive-summary': 'Summary', comparison: 'Comparison', metric: 'Measure', chart: 'Evidence',
  table: 'Ledger', timeline: 'Milestones', process: 'Process', quote: 'Quotation', image: 'Exhibit',
  conclusion: 'Conclusion', appendix: 'Appendix', agenda: 'Agenda',
};

/** A single native scene painter for all registered layout families. */
export function compose(layout, theme, slide, plan, material, art, { fitOnly = false, compactFlow = false } = {}) {
  const { design } = slide;
  const visual = design.visualization;
  let visualizationReview;
  let plotSideNote;
  const { background, ink, secondary, signal } = compositionPalette(layout, design);
  const spacing = flowSpacing(design);
  const slots = new Map(layout.slots.map((slot) => [slot.name, slot]));
  const incompatible = new Set(incompatibleOverrides(slide, layout));
  const elements = [], diagnostics = [], overflowNotes = [];
  const sources = normalizedSources(slide);
  const used = new Set();
  const exhibit = layout.advanced.family === 'picture-exhibit';
  const groupId = `${design.slideId}/content`;
  const [, , contentTitle, body, labelPt, caption] = theme.typography.scale;
  const bodyEntry = { id: 'bodyContent', value: slide.bodyContent, field: 'bodyContent' };
  const subtitle = slide.subtitle || (slide.type === 'title' ? plan.subtitle : '');
  const fullId = (value) => `${design.slideId}/${value}`;
  const ranks = { eyebrow: 0, title: 1, subtitle: 2, hero: 3, 'hero-secondary': 4, credit: 5, 'credit-secondary': 6,
    bodyContent: 7, footer: 1000, diagnostic: 1001 };
  let order = 10;
  function add(slot, role, extra = {}, logicalId = slot.name, field = slot.name) {
    const decoration = role === 'decoration' || role === 'background';
    const next = {
      id: fullId(logicalId), slot: slot.name, kind: slot.kind, box: slot.box, groupId, role,
      z: elements.length, readingOrder: decoration ? null : ranks[logicalId] ?? order++,
      contentRef: decoration ? null : { slideId: design.slideId, field },
      allowBleed: layout.bleed.includes(slot.name),
      allowedOverlaps: layout.overlaps.flatMap(([a, b]) => a === slot.name ? [fullId(b)] : b === slot.name ? [fullId(a)] : []),
      ...extra,
    };
    elements.push(next);
    return next;
  }
  function warn(code, message, slot, complete) {
    diagnostics.push({ code, message, ...(slot && { slot }) });
    if (complete !== undefined) overflowNotes.push(`${slot}: ${typeof complete === 'string' ? complete : JSON.stringify(complete)}`);
  }
  for (const name of incompatible) warn('INCOMPATIBLE_OVERRIDE', 'Saved position retained; it does not fit this protected region.', name);

  function prepare(slot, value, options = {}) {
    const { role = 'support', faceRole = 'body', size = body, floor = theme.readability.bodyFloor, color = ink } = options;
    const font = slot.faceRole ?? faceRole;
    const typography = typeFor(theme, font, value);
    const override = !incompatible.has(slot.name) && slide.textPlacement?.[slot.name];
    const frame = override ? absolutePlacement(override) : slot.box;
    const spacing = (font === 'display' && theme.typography.displayLeading) || theme.typography.lineSpacing;
    const fit = fitText(value.trim(), frame, typography, slot.points ?? size, Math.min(slot.points ?? size, floor), spacing);
    const overrideInk = slot.ink === layout.presentation.signal ? signal : slot.ink;
    return { role, box: frame, typography, fit, text: value, color: overrideInk ?? color,
      align: override?.align ?? slot.align ?? (typography.direction === 'rtl' ? 'right' : 'left'),
      overrideRegion: layout.overrides[slot.name] ?? null };
  }
  function text(slot, value, options, logicalId = slot?.name, field = logicalId) {
    if (!value?.trim()) return true;
    if (!slot) {
      warn('TEXT_OVERFLOW', 'This composition has no compatible place for this material.', field, value);
      return false;
    }
    const fit = prepare(slot, value, options);
    if (fit.fit.status === 'overflow') {
      warn(options?.overflowCode ?? (slot.name === 'footer' ? 'HIDDEN_CITATION' : 'TEXT_OVERFLOW'),
        'This text cannot fit at the approved type floor. Full text stays in notes.', slot.name, value);
      return false;
    }
    add(slot, fit.role, fit, logicalId, field);
    return true;
  }
  function named(name, value, options) { return text(slots.get(name), value, options, name); }
  function picture(name, data, reference) {
    const slot = slots.get(name);
    if (!data || !slot) return;
    if (data.placement) {
      const { diagnostic, ...placed } = placeOwnedPicture(data, data.placement, slot.box);
      if (diagnostic) warn('CROP_FALLBACK', diagnostic, name);
      add(slot, layout.bleed.includes(name) ? 'background' : 'exhibit', { ...placed,
        asset: { ...data, alt: data.placement.alt || data.alt || data.placement.caption || data.caption || '' },
        mediaAttribution: { fileName: data.fileName, locator: data.locator, ref: data.ref },
        continuity: data.placement.continuity ?? null,
      }, name, 'design.pictures');
      return;
    }
    add(slot, slot.name === 'hero' && layout.bleed.includes('hero') ? 'background' : 'exhibit',
      { asset: data, crop: resolveCrop(data, reference.focal, slot.box),
        continuity: name === 'hero' ? design.continuity ?? null : null },
      name, name === 'hero' ? 'design.asset' : 'design.material.second');
  }

  if (layout.bleed.includes('hero')) picture('hero', art.primary, design.asset);
  for (const slot of layout.slots.filter(({ kind }) => kind === 'shape')) add(slot, 'decoration', {
    style: slot.mark.fill === layout.presentation.signal && slot.mark.fill !== background
      ? { ...slot.mark, fill: signal } : slot.mark,
  });
  const meta = material.page ? `Part ${material.page.index} of ${material.page.total}` : String(slide.slideNumber).padStart(2, '0');
  const folio = sectionFolio[slide.type] ?? theme.displayName;
  named('eyebrow', `${folio.toUpperCase()}  /  ${meta}`, { faceRole: 'evidence', size: labelPt, color: signal, floor: 10, role: 'meta' });
  named('title', slide.title, { size: contentTitle, floor: theme.readability.titleFloor, faceRole: 'display', role: 'headline' });
  named('subtitle', subtitle, { color: secondary });

  if (!layout.bleed.includes('hero')) picture('hero', art.primary, design.asset);
  picture('hero-secondary', art.secondary, material.second);
  const creditOptions = { role: 'credit', size: caption, floor: caption, color: secondary };
  if (art.primary && !art.primary.placement && slots.has('hero')) named('credit', captionFor(art.primary, material.caption), creditOptions);
  else if (design.asset) warn('UNDISPLAYED_ASSET', 'The original picture remains pinned on the slide.', 'hero', {
    asset: design.asset, caption: material.caption,
  });
  if (art.secondary && !art.secondary.placement && slots.has('hero-secondary')) named('credit-secondary', captionFor(art.secondary, material.second.caption), creditOptions);
  else if (material.second) warn('UNDISPLAYED_ASSET', 'The second picture remains pinned on the slide.', 'hero-secondary', material.second);

  for (const placement of design.pictures?.placements ?? []) {
    const primary = placement.slot === 'hero';
    const asset = primary ? art.primary : art.secondary;
    if (!asset) {
      warn('MISSING_ASSET', 'The exact pinned source picture is unavailable.', placement.slot, placement.ref);
      continue;
    }
    const origin = [asset.fileName, locatorLabel(asset.locator)].filter(Boolean).join(' · ');
    const description = placement.caption || asset.caption;
    const attribution = [placement.credit, origin].filter(Boolean).join(' · ');
    if (!fitOnly) overflowNotes.push(`Picture (${placement.slot}): ${attribution}`
      + `${description ? `\nCaption: ${description}` : ''}${asset.caption && asset.caption !== description ? `\nOriginal caption: ${asset.caption}` : ''}`
      + `\nAsset revision: ${asset.ref.revision} · ${asset.ref.id}`);
    if (!slots.has(placement.slot)) {
      warn('UNDISPLAYED_ASSET', 'This layout cannot display the pinned source picture.', placement.slot);
      continue;
    }
    const creditSlot = primary ? 'credit' : 'credit-secondary';
    const captionOptions = { ...creditOptions, overflowCode: 'MEDIA_ATTRIBUTION_IN_NOTES' };
    const shortName = asset.fileName.length <= 38 ? asset.fileName : `${asset.fileName.slice(0, 35)}…`;
    const shortOrigin = [shortName, locatorLabel(asset.locator)].filter(Boolean).join(' · ');
    if (!named(creditSlot, [description, attribution].filter(Boolean).join(' · '), captionOptions)) {
      named(creditSlot, shortOrigin, captionOptions);
    }
  }

  if (slots.has('bodyContent') && bodyEntry.value?.trim()) {
    named('bodyContent', bodyEntry.value, slide.type === 'quote' ? { faceRole: 'display', floor: 18 } : {});
    used.add(bodyEntry.id);
  }
  const visualFrame = layout.advanced.family === 'visualization' && slots.get('flow');
  if (visualFrame) {
    const rendered = structuredVisualization(visual, visualFrame.box, theme, signal, { clearLinks: layout.version === 2 });
    const sizeFor = ({ display, compact, emphasis }) => display
      ? { faceRole: 'display', size: 40, floor: 23, color: signal }
      : compact ? { size: labelPt, floor: 11, color: emphasis ? signal : secondary }
        : { size: body, floor: theme.readability.bodyFloor, color: emphasis ? signal : ink };
    const clips = rendered.elements.some((entry) => entry.kind === 'text'
      && prepare({ name: 'visual', box: entry.box }, entry.text, sizeFor(entry)).fit.status === 'overflow');
    if (rendered.reason || clips) {
      const message = rendered.reason ?? 'The visualization labels exceed the protected frame at readable type.';
      warn('VISUAL_INELIGIBLE', `${message} See the original structured material in the notes.`, 'visualization', visual);
      const ledger = structuredLedger(visual);
      const table = ledger && tableEvidence(theme, visualFrame, ledger, layout.density, { maxRowHeight: .65 });
      if (table) add({ ...visualFrame, name: 'table', kind: 'table' }, 'evidence', { ...table, sourceReferences: sources },
        'visual-ledger', 'design.visualization');
      visualizationReview = { requested: visual.family ?? visual.kind, resolved: table ? 'ledger' : 'notes', reasons: [{ code: 'VISUAL_INELIGIBLE', message }] };
    } else {
      const edges = rendered.elements.filter(({ style }) => style?.geometry === 'connector');
      for (const entry of rendered.elements) {
        const slot = { name: 'visual', kind: entry.kind, box: entry.box };
        if (entry.kind === 'text') text(slot, entry.text, sizeFor(entry), entry.id, 'design.visualization');
        else add(slot, entry.relationship ? 'connector' : 'decoration', { style: entry.style,
          ...(entry.relationship && { relationship: entry.relationship, readingOrder: 900 + edges.indexOf(entry),
            allowedOverlaps: edges.map(({ id }) => fullId(id)) }),
        }, entry.id);
      }
      if (rendered.disclosure) warn('VISUAL_FALLBACK', rendered.disclosure, 'visualization');
      visualizationReview = { requested: visual.family ?? visual.kind, resolved: rendered.disclosure ? 'labeled-values' : visual.family ?? visual.kind,
        reasons: rendered.disclosure ? [{ code: 'VISUAL_FALLBACK', message: rendered.disclosure }] : [] };
      overflowNotes.push(`Visualization inputs: ${JSON.stringify(visual)}`);
    }
  }
  const nativePlot = layout.advanced.family !== 'ledger' && (!exhibit || slide.chartData) && slots.get('chart');
  const nativeLedger = (!exhibit || !nativePlot && slide.tableData) && slots.get('table');
  if (nativePlot) {
    const twoSeries = layout.advanced.twoSeries;
    const plotTheme = twoSeries && slide.chartData?.series.length === 2
      ? { ...theme, chart: { ...theme.chart, series: twoSeries } } : theme;
    const plot = visual?.kind === 'chart' ? resolveChart(plotTheme, nativePlot, slide) : plotEvidence(plotTheme, nativePlot, slide);
    if (plot.report) visualizationReview = { ...plot.report, resolved: plot.code ? 'ledger' : plot.chartType };
    if (plot.code) warn(plot.code, plot.message, 'chart', slide.chartData);
    else {
      const basis = visual?.seriesBasis?.filter(({ series, basis }) => !series.toLowerCase().includes(basis))
        .map(({ series, basis }) => `${series}: ${basis}`).join(' / ');
      named('plot-label', [plot.label, basis].filter(Boolean).join(' · '), { size: labelPt, floor: 11, role: 'evidence-label' });
      if (nativePlot.box.h < 2 && !plot.visual) {
        // Office places labels and the optional legend outside the inner plot.
        // A fraction alone leaves too little room on the compact dashboard.
        const bottomBand = plot.data.series.length > 1 ? .59 : .37;
        plot.plot.h = Math.min(plot.plot.h, 1 - plot.plot.y - bottomBand / nativePlot.box.h);
      }
      add(nativePlot, 'evidence', { ...plot, sourceReferences: slide.chartData.source ? [slide.chartData.source] : sources });
      plotSideNote = plot.visual?.rail;
      if (plot.visual?.annotation) overflowNotes.push(`Chart annotation: ${plot.visual.annotation}`);
      if (plot.visual) overflowNotes.push(`Visualization inputs: ${JSON.stringify(visual)}`);
    }
  }
  if (nativeLedger) {
    const chartAsTable = !nativePlot && slide.chartData
      && (visual?.kind === 'chart' ? chartLedger(slide) : literalLedger(slide.chartData, design.evidence));
    const data = chartAsTable || slide.tableData;
    const groups = visual?.kind === 'table' ? visual.groupedColumns ?? [] : [];
    const axes = visual?.kind === 'matrix' && visual.axes;
    const validGroups = groups.length > 0 && groups.at(-1).last < data?.header.length;
    if (groups.length && !validGroups) warn('VISUAL_FALLBACK', 'The named column groups exceed the saved table width.', 'table');
    const ledgerSlot = validGroups || axes ? { ...nativeLedger, box: {
      ...nativeLedger.box, y: nativeLedger.box.y + .27, h: nativeLedger.box.h - .27,
    } } : nativeLedger;
    const table = data && tableEvidence(theme, ledgerSlot, data, layout.density);
    if (!table) warn(data ? 'LEDGER_OVERFLOW' : 'MISSING_LEDGER', data
      ? 'The ledger cannot fit at the evidence type floor. A continuation may be available.' : 'No rows for this ledger.', 'table', data);
    else {
      if (slots.has('ledger-label')) named('ledger-label', 'Source ledger', { size: labelPt, floor: 11, role: 'evidence-label' });
      if (visual?.kind === 'table') {
        const roles = new Map(visual.rows?.map(({ label, role }) => [label, role]));
        table.rowRoles = data.rows.map(([label]) => roles.get(label));
        table.style.total = theme.table.border;
        table.style.totalInk = theme.color.ink;
      }
      if (validGroups) {
        for (const { label, first, last } of groups) {
          const width = nativeLedger.box.w / data.header.length;
          text({ name: 'column-group', kind: 'text', box: pos(nativeLedger.box.x + first * width,
            nativeLedger.box.y, (last - first + 1) * width, .25) }, label,
          { role: 'evidence-label', size: labelPt, floor: 11, color: signal }, `column-group-${first}`, 'design.visualization');
        }
      }
      if (axes) text({ name: 'matrix-axes', kind: 'text', box: pos(nativeLedger.box.x, nativeLedger.box.y, nativeLedger.box.w, .25) },
        `Rows: ${axes[0]} · Columns: ${axes[1]}`, { role: 'evidence-label', size: labelPt, floor: 11, color: signal },
        'matrix-axes', 'design.visualization');
      add(nativeLedger, 'evidence', { ...table, sourceReferences: data.source ? [data.source] : sources },
        chartAsTable ? 'alternate-table' : 'table', chartAsTable ? 'chartData' : 'tableData');
    }
    if (chartAsTable) {
      overflowNotes.push(`Chart: ${slide.chartData.title || 'Untitled'} · ${design.evidence?.period ?? 'period unspecified'}`);
      if (visual?.kind === 'chart') overflowNotes.push(`Visualization inputs: ${JSON.stringify(visual)}`);
      if (slide.tableData) warn('UNDISPLAYED_EVIDENCE', 'The supplementary ledger stays in notes.', 'table', slide.tableData);
    }
  }
  if (!nativePlot && !nativeLedger && slide.chartData) warn('UNDISPLAYED_EVIDENCE', 'Chart data remains in notes.', 'chart', slide.chartData);
  if (!nativeLedger && slide.tableData) warn('UNDISPLAYED_EVIDENCE', 'Table rows remain in notes.', 'table', slide.tableData);

  function metricEntry(entry, valueSlot, labelSlot) {
    const copy = describeMetric(entry.value);
    text(valueSlot, copy['metric-value'], { faceRole: 'display', size: 39, floor: 22, color: signal, role: 'metric' },
      `${entry.id}-value`, entry.field);
    text(labelSlot, copy['metric-label'], { size: 15, floor: 14, color: secondary, role: 'metric-label' },
      `${entry.id}-label`, entry.field);
    used.add(entry.id);
  }

  const metricStrip = slots.get('metrics')?.box;
  if (metricStrip && material.metrics.length) {
    const { x, y, w, h } = metricStrip;
    const step = w / material.metrics.length;
    material.metrics.forEach((entry, n) => {
      const slot = (name, top, height) => ({ name, kind: 'text', box: pos(x + step * n, y + top, step - .12, height) });
      metricEntry(entry, slot('metric-value', 0, h * .55), slot('metric-label', h * .59, h * .41));
    });
  } else if (slots.has('metric-value') && material.metrics.length) {
    metricEntry(material.metrics[0], slots.get('metric-value'), slots.get('metric-label'));
  }

  function group(item, frame, numbered = null) {
    const { x, y, w, h } = frame;
    const heading = [numbered, item.label].filter(Boolean).join('  ');
    const inset = heading ? .34 : 0;
    if (inset) text({ name: 'item-heading', kind: 'text', box: pos(x, y, w, .30) }, heading,
      { faceRole: 'evidence', size: labelPt, floor: 11, color: signal, role: 'label' }, `${item.id}-label`, item.field);
    text({ name: item.id.startsWith('point-') ? item.id : 'item-copy', kind: 'text', box: pos(x, y + inset, w, h - inset) },
      item.value, {}, item.id, item.field);
    used.add(item.id);
  }
  const regions = [...slots.values()].filter(({ name }) => name.startsWith('region-'));
  material.items.slice(0, regions.length).forEach((entry, index) => group(entry, regions[index].box, entry.label ? null : String(index + 1).padStart(2, '0')));
  const rhythm = layout.advanced.sequence;
  const sequence = slots.get('sequence');
  if (sequence && material.items.length) {
    const { x, y, w, h } = sequence.box;
    const items = material.items;
    const vertical = rhythm === 'vertical';
    const offset = rhythm === 'alternating';
    items.forEach((entry, n) => {
      const count = items.length;
      const step = vertical ? h / count : w / count;
      const frame = vertical ? pos(x + .23, y + n * step, w - .26, step - .07)
        : pos(x + n * step, y + (offset && n % 2 ? .47 : 0) + .19, step - .14, h - .68);
      if (frame.h < .60) return;
      const tick = vertical ? pos(x, frame.y + .11, .10, .10) : pos(frame.x, frame.y - .13, Math.min(.53, frame.w), .024);
      add({ name: `tick-${n}`, box: tick, kind: 'shape' }, 'decoration',
        { style: { fill: design.customization?.accent ? signal : layout.advanced.sequenceInk, geometry: vertical ? 'ellipse' : 'line' } });
      group(entry, frame, String(n + 1).padStart(2, '0'));
    });
  }

  const pieces = [
    ...(bodyEntry.value?.trim() ? [bodyEntry] : []), ...material.items,
    ...material.metrics.map((entry) => {
      const metric = describeMetric(entry.value);
      return { ...entry, value: `${metric['metric-value']} · ${metric['metric-label']}` };
    }),
    ...(plotSideNote && slots.has('flow') ? [{ id: 'chart-annotation', field: 'design.visualization', value: plotSideNote }] : []),
  ].filter(({ id }) => !used.has(id));
  const flow = visualFrame ? undefined : slots.get('flow');
  const exclusive = layout.advanced.alternate?.some(([name, ...others]) => name === 'flow'
    && elements.some(({ slot }) => others.includes(slot)));
  let y = flow?.box.y;
  for (const entry of pieces) {
    const value = entry.label ? `${entry.label}\n${entry.value}` : entry.value;
    const { id, field } = entry;
    if (!flow || exclusive || y >= flow.box.y + flow.box.h - .12) {
      warn('TEXT_OVERFLOW', 'Further content needs more room. The complete item stays in notes.', field, value);
      continue;
    }
    const compact = { name: id === 'bodyContent' || id.startsWith('point-') ? id : 'item-copy', kind: 'text',
      ...(flow.align && { align: flow.align }),
      box: pos(flow.box.x, y, flow.box.w, flow.box.y + flow.box.h - y) };
    const fitted = prepare(compact, value, compactFlow ? { size: theme.readability.bodyFloor } : {});
    if (fitted.fit.status === 'overflow') {
      warn('TEXT_OVERFLOW', 'The remaining reading area cannot fit this item. Full text stays in notes.', field, value);
      continue;
    }
    const height = fitted.fit.lines.length * fitted.fit.leading / inkPt + .025;
    add(compact, 'support', { ...fitted, flowItem: true, box: { ...compact.box, h: Math.min(height, compact.box.h) } }, id, field);
    y += height + spacing;
  }
  const citations = sourceLabel(sources, slide);
  if (visual) {
    const note = visual.kind === 'matrix' && visual.axes ? `Axes: ${visual.axes.join(' / ')}`
      : visual.kind === 'table' && visual.groupedColumns ? visual.groupedColumns.map(({ label, first, last }) =>
        `${label}: columns ${first + 1}–${last + 1}`).join(' · ') : '';
    if (note) overflowNotes.push(note);
    if (visual.annotation && !nativePlot) overflowNotes.push(visual.annotation);
    if (nativeLedger && visual.kind === 'matrix' && ['risk', 'priority'].includes(visual.family) && !visual.axes) {
      warn('VISUAL_FALLBACK', 'Matrix axes were not supplied. The original values are displayed as a neutral table.', 'table');
    }
  }
  if (citations.length) {
    overflowNotes.push(`Sources: ${citations.join(' | ')}`);
    const citation = `Source: ${citations[0]}${citations.length > 1 ? ` · +${citations.length - 1} in notes` : ''}`;
    named('footer', citation, { role: 'citation', size: caption, floor: caption, color: secondary });
  }
  if (!fitOnly && diagnostics.some(({ code }) => !['INCOMPATIBLE_OVERRIDE', 'CROP_FALLBACK'].includes(code))) {
    named('diagnostic', diagnostics.some(({ code }) => code === 'MISSING_ASSET') ? 'Source picture unavailable. See the slide notes.'
      : diagnostics.some(({ code }) => code === 'MEDIA_ATTRIBUTION_IN_NOTES') ? 'Full picture credit is in the slide notes.'
        : 'Some material could not fit. See the slide notes.', {
      role: 'diagnostic', size: 11, floor: 10, color: ink,
    });
  }
  return {
    slideId: design.slideId, semanticType: slide.type, policy: design.policy, canvas: DESIGN_CANVAS,
    theme: pin(design.theme), layout: pin(layout), requestedLayout: pin(design.layout), capabilities: layout.native,
    background, groups: [{ id: groupId, role: 'content' }], sourceReferences: sources,
    elements, diagnostics, overflowNotes, composition: layout.advanced.family, rhythm: layout.advanced.rhythm,
    ...(visualizationReview && { visualizationReview }),
  };
}
