const box = (x, y, w, h) => ({ x, y, w, h });
const within = (frame, x, y, w, h) => box(frame.x + x * frame.w, frame.y + y * frame.h, w * frame.w, h * frame.h);
const fallback = (reason) => ({ reason, elements: [] });
const words = (values) => values.filter(Boolean).join(' · ');
const n = (value) => String(value).replace('-', '−');

function painter(frame, theme, signal) {
  const elements = [];
  return {
    elements,
    label(id, text, x, y, w, h, style = {}) {
      elements.push({ kind: 'text', id, text, box: within(frame, x, y, w, h), ...style });
    },
    bar(id, x, y, w, h, fill = signal) {
      if (w > 0 && h > 0) elements.push({ kind: 'shape', id, box: within(frame, x, y, w, h), style: { fill, geometry: 'rect' } });
    },
    connector(id, start, end, relationship) {
      const [x1, y1] = start, [x2, y2] = end;
      const x = Math.min(x1, x2), y = Math.min(y1, y2);
      const area = within(frame, x, y, Math.abs(x2 - x1) || .001, Math.abs(y2 - y1) || .001);
      elements.push({ kind: 'shape', id, box: area, relationship,
        style: { fill: signal, geometry: 'connector', weight: Math.max(.8, theme.diagram.weight),
          dx: (x2 - x1) * frame.w, dy: (y2 - y1) * frame.h } });
    },
  };
}

function positionsByDepth(nodes, edges, hierarchy) {
  const incoming = new Map(nodes.map(({ id }) => [id, []]));
  for (const edge of edges) incoming.get(edge.to).push(edge.from);
  const roots = nodes.filter(({ id }) => !incoming.get(id).length);
  if (roots.length !== 1 || hierarchy && nodes.some(({ id }) => incoming.get(id).length > 1)) return null;
  const levels = new Map([[roots[0].id, 0]]);
  for (let pass = 0; pass < nodes.length; pass++) {
    for (const { id } of nodes) {
      if (levels.has(id) || !incoming.get(id).every((parent) => levels.has(parent))) continue;
      levels.set(id, 1 + Math.max(...incoming.get(id).map((parent) => levels.get(parent))));
    }
  }
  if (levels.size !== nodes.length || edges.some(({ from, to }) => levels.get(to) !== levels.get(from) + 1)) return null;
  const groups = Array.from({ length: 1 + Math.max(...levels.values()) }, (_, level) =>
    nodes.filter(({ id }) => levels.get(id) === level));
  return groups.length <= 3 && groups.every((group) => group.length <= 3) ? groups : null;
}

function diagramLayout(visual, paint, clearLinks) {
  const { family, nodes, edges } = visual;
  const ids = new Set(nodes.map(({ id }) => id));
  const pairs = new Set(edges.map(({ from, to }) => `${from}/${to}`));
  if (pairs.size !== edges.length || edges.some(({ from, to }) => from === to || !ids.has(from) || !ids.has(to))) {
    return fallback('An edge has a missing, repeated or self-referencing target.');
  }
  const positions = new Map();
  const horizontal = family === 'horizontal' || family === 'timeline' && visual.orientation !== 'vertical';
  const graph = ['workflow', 'hierarchy', 'cycle'].includes(family);
  const hasLabels = edges.some(({ label }) => label);
  const band = hasLabels ? .74 : .9;
  if (family === 'workflow' || family === 'hierarchy') {
    const groups = positionsByDepth(nodes, edges, family === 'hierarchy');
    if (!edges.length || !groups) return fallback('The relationships do not form a supported single-root, adjacent-level graph.');
    const vertical = family === 'hierarchy';
    const pitch = (vertical ? band : 1) / groups.length;
    groups.forEach((group, depth) => group.forEach(({ id }, i) => {
      const cross = (vertical ? 1 : band) / group.length;
      const spread = vertical ? Math.min(.31, cross * .88) : Math.min(.27, cross * .84);
      const lead = (i + .5) * cross - spread / 2;
      positions.set(id, vertical ? box(lead, depth * pitch, spread, pitch * .71)
        : box(depth * pitch, lead, pitch * .76, spread));
    }));
  } else if (family === 'cycle') {
    if (nodes.length !== 4 || edges.length !== 4 || nodes.some(({ id }, index) =>
      !pairs.has(`${id}/${nodes[(index + 1) % nodes.length].id}`))) {
      return fallback('A cycle requires four supplied steps and an explicit closing edge in the authored order.');
    }
    const ring = [[.08, 0], [.64, 0], [.64, .48], [.08, .48]];
    nodes.forEach(({ id }, i) => positions.set(id, box(...ring[i], .28, .24)));
  } else if (family === 'roadmap') {
    const lanes = visual.lanes ?? [];
    if (nodes.some(({ lane }) => !lanes.some(({ id }) => id === lane)) || edges.length) {
      return fallback('Roadmap stages need explicit lanes; dependency edges require a workflow.');
    }
    lanes.forEach(({ id, label }, row) => {
      const stages = nodes.filter(({ lane }) => lane === id);
      const y = row / lanes.length;
      paint.label(`lane-${id}`, label, 0, y, .16, .17, { emphasis: true });
      stages.forEach((node, col) => positions.set(node.id, box(.18 + col * .82 / stages.length, y, .75 / stages.length, .9 / lanes.length)));
    });
  } else if (horizontal || family === 'facts') {
    if (nodes.length > 5 || edges.some(({ from, to }) => nodes.findIndex(({ id }) => id === to) !== nodes.findIndex(({ id }) => id === from) + 1)) {
      return fallback('This frame fits two to five ordered items and only explicitly adjacent edges.');
    }
    const pitch = 1 / nodes.length;
    nodes.forEach(({ id }, i) => positions.set(id, box(i * pitch, .1, pitch * .81, .48)));
  } else {
    if (edges.some(({ from, to }) => nodes.findIndex(({ id }) => id === to) !== nodes.findIndex(({ id }) => id === from) + 1)) {
      return fallback('Vertical steps can connect only explicitly adjacent stages.');
    }
    const pitch = band / nodes.length;
    nodes.forEach(({ id }, i) => positions.set(id, box(.04, i * pitch, .91, pitch * .83)));
  }

  const dated = nodes.filter(({ date }) => date);
  if (family === 'timeline' && dated.some(({ date }, i) => i > 0 && date.value < dated[i - 1].date.value)) {
    return fallback('Supplied timeline dates disagree with the authored order.');
  }
  const nodeLabels = new Map(nodes.map(({ id, label }) => [id, label]));
  for (const { id, from, to, label } of edges) {
    const a = positions.get(from), b = positions.get(to);
    const sideways = (horizontal || family === 'workflow') || family === 'cycle' && a.y === b.y;
    const direction = sideways ? Math.sign(b.x - a.x) : Math.sign(b.y - a.y);
    const start = sideways ? [a.x + (direction > 0 ? a.w : 0), a.y + a.h / 2] : [a.x + a.w / 2, a.y + (direction > 0 ? a.h : 0)];
    const end = sideways ? [b.x + (direction > 0 ? 0 : b.w), b.y + b.h / 2] : [b.x + b.w / 2, b.y + (direction > 0 ? 0 : b.h)];
    if (clearLinks) {
      const axis = sideways ? 0 : 1;
      const gap = Math.min(sideways ? .017 : .04, Math.abs(end[axis] - start[axis]) * .24);
      start[axis] += direction * gap;
      end[axis] -= direction * gap;
    }
    paint.connector(`edge-${id}`, start, end, { from, to, label: words([`${nodeLabels.get(from)} → ${nodeLabels.get(to)}`, label]) });
  }
  nodes.forEach(({ id, label, role, detail, date }, index) => {
    const { x, y, w, h } = positions.get(id);
    const rail = words([!graph && String(index + 1).padStart(2, '0'), role, date && `${date.value} · ${date.basis}`]);
    if (h < .19) {
      paint.label(`node-${id}`, label, x, y, w * .34, h, { emphasis: true });
      if (rail || detail) paint.label(`detail-${id}`, words([rail, detail]), x + w * .37, y, w * .63, h, { compact: true });
      return;
    }
    if (rail) paint.label(`index-${id}`, rail, x, y, w, .11, { compact: true, emphasis: true });
    const offset = rail ? .12 : 0;
    paint.label(`node-${id}`, label, x, y + offset, w, detail ? .14 : h - offset, { emphasis: true });
    if (detail) paint.label(`detail-${id}`, detail, x, y + offset + .15, w, Math.max(.09, h - offset - .15), { compact: true });
  });
  if (hasLabels) paint.label('relationships', edges.filter(({ label }) => label).map(({ from, to, label }) =>
    `${nodes.find(({ id }) => id === from).label} → ${nodes.find(({ id }) => id === to).label}: ${label}`).join('  |  '),
  0, .83, 1, .16, { compact: true });
  if (family === 'timeline' && !hasLabels) paint.label('sequence-scale', 'Equal spacing shows sequence, not elapsed time.', 0, .87, 1, .13, { compact: true });
  return { elements: paint.elements };
}

function funnelLayout(visual, paint) {
  const { stages, cohort, period } = visual;
  const nested = visual.nested && stages[0].count > 0 && stages.every(({ count }, i) => !i || count <= stages[i - 1].count);
  const max = Math.max(...stages.map(({ count }) => count), 1);
  const step = .83 / stages.length;
  paint.label('scope', words([cohort, period, nested ? `% of first stage (${stages[0].count})` : 'Independent counts · no conversion implied']),
    0, 0, 1, .13, { compact: true, emphasis: true });
  stages.forEach(({ id, label, count }, index) => {
    const y = .15 + step * index;
    const w = count / max * .57;
    paint.bar(`magnitude-${id}`, nested ? .26 + (.57 - w) / 2 : .26, y + .015, w, step * .47);
    paint.label(`stage-${id}`, label, 0, y, .24, step * .86, { emphasis: true });
    const readout = nested ? `${n(count)} (${(count / stages[0].count * 100).toFixed(1)}%)` : n(count);
    paint.label(`count-${id}`, readout, .85, y, .15, step * .86, { compact: true });
  });
  return { elements: paint.elements, ...(nested ? {} : { disclosure: 'Independent bars: funnel cohort/order was not verified.' }) };
}

function bridgeLayout(visual, paint, theme) {
  const { entries, unit, period } = visual;
  const head = entries[0], tail = entries.at(-1);
  if (head.role !== 'opening' || tail.role !== 'closing' || entries.slice(1, -1).some(({ role }) => role !== 'change')) {
    return fallback('A bridge requires a supplied opening, signed changes, and a supplied closing total.');
  }
  let preceding = head.value;
  const bars = entries.map(({ role, value }) => {
    if (role !== 'change') return [0, value];
    const start = preceding;
    preceding += value;
    return [start, preceding];
  });
  const scale = Math.max(1, ...entries.map(({ value }) => Math.abs(value)));
  if (Math.abs(preceding - tail.value) > Number.EPSILON * scale * entries.length * 4) {
    return fallback('Supplied closing value does not reconcile with the opening and signed changes.');
  }
  const min = Math.min(0, ...bars.flat()), max = Math.max(0, ...bars.flat());
  const y = (value) => .74 - .49 * (value - min) / (max - min || 1);
  const pitch = 1 / bars.length;
  paint.label('scope', `${unit} · ${period} · opening plus signed contributions`, 0, 0, 1, .13, { emphasis: true, compact: true });
  paint.bar('zero', 0, y(0), 1, .004, theme.table.border);
  entries.forEach(({ id, role, value, label }, i) => {
    const [start, end] = bars[i];
    const x = i * pitch;
    paint.bar(`bridge-${id}`, x + pitch * .16, Math.min(y(start), y(end)), pitch * .61, Math.abs(y(start) - y(end)),
      role === 'change' && value < 0 ? theme.color.negative ?? theme.color.secondary : undefined);
    paint.label(`entry-${id}`, label, x, .78, pitch * .95, .11, { compact: true });
    paint.label(`value-${id}`, `${role === 'change' && value > 0 ? '+' : ''}${n(value)}`, x, .90, pitch * .95, .10, { emphasis: true, compact: true });
  });
  return { elements: paint.elements };
}

function kpiLayout(visual, paint) {
  const { metrics } = visual;
  const pitch = 1 / metrics.length;
  let disclosure;
  metrics.forEach(({ id, label, value, unit, period, basis, baseline, calculation, progress, detail }, i) => {
    const x = i * pitch;
    const width = pitch * .93;
    paint.bar(`rule-${id}`, x, 0, width, .013);
    paint.label(`label-${id}`, label, x, .08, width, .13, { emphasis: true });
    paint.label(`value-${id}`, `${n(value)}${unit === '%' ? '%' : ` ${unit}`}`, x, .24, width, .31, { display: true });
    const status = words([period, basis, baseline && `${baseline.label}: ${n(baseline.value)} ${baseline.unit} (${baseline.basis})`]);
    paint.label(`context-${id}`, status, x, .59, width, .17, { compact: true });
    let extra = detail;
    if (calculation || progress) {
      if (!baseline || baseline.unit !== unit || progress && !(basis === 'actual' && baseline.basis === 'target'
        && value >= 0 && baseline.value > 0 && value <= baseline.value)) {
        disclosure = 'The requested delta or progress lacks a valid same-unit baseline; the supplied measures are shown separately.';
      } else if (progress) {
        const ratio = value / baseline.value;
        paint.bar(`target-${id}`, x, .94, width, .008);
        paint.bar(`progress-${id}`, x, .96, width * ratio, .025);
        extra = words([`Derived: ${(ratio * 100).toFixed(1)}% of target`, detail]);
      } else {
        const delta = Number((value - baseline.value).toPrecision(15));
        extra = words([`Derived delta: ${n(delta)} ${unit === '%' ? 'pp' : unit}`, detail]);
      }
    }
    if (extra) paint.label(`detail-${id}`, extra, x, .78, width, .15, { compact: true });
  });
  return { elements: paint.elements, disclosure };
}

export function structuredVisualization(visual, frame, theme, signal, { clearLinks = false } = {}) {
  const paint = painter(frame, theme, signal);
  if (visual.kind === 'diagram') return diagramLayout(visual, paint, clearLinks);
  if (visual.kind === 'funnel') return funnelLayout(visual, paint);
  if (visual.kind === 'bridge') return bridgeLayout(visual, paint, theme);
  if (visual.kind === 'kpi') return kpiLayout(visual, paint);
  const names = { strength: 'Strengths', weakness: 'Weaknesses', opportunity: 'Opportunities', threat: 'Threats' };
  if (!visual.quadrants) return fallback('SWOT needs four explicitly classified entries.');
  Object.keys(names).forEach((id, i) => {
    const x = i % 2 * .52, y = Math.floor(i / 2) * .46;
    paint.bar(`rule-${id}`, x, y, .46, .012);
    paint.label(`axis-${id}`, names[id], x, y + .06, .46, .12, { emphasis: true });
    paint.label(`fact-${id}`, visual.quadrants.find((entry) => entry.id === id).text, x, y + .22, .46, .19);
  });
  return { elements: paint.elements };
}

export function structuredLedger(visual) {
  if (visual.kind === 'diagram') {
    return { header: ['Item', 'Role / lane', 'Date / detail', 'Supplied outgoing links'], rows: visual.nodes.map((node) => [
      node.label, words([node.role, visual.lanes?.find(({ id }) => id === node.lane)?.label ?? node.lane]),
      words([node.date && `${node.date.value} (${node.date.basis})`, node.detail]),
      visual.edges.filter(({ from }) => from === node.id).map(({ to, label }) =>
        words([visual.nodes.find(({ id }) => id === to)?.label ?? to, label])).join('; '),
    ]) };
  }
  if (visual.kind === 'bridge') return { header: ['Entry', 'Role', `Value (${visual.unit})`, 'Period'],
    rows: visual.entries.map(({ label, role, value }) => [label, role, String(value), visual.period]) };
  if (visual.kind === 'funnel') return { header: ['Stage', 'Count', 'Cohort / period'],
    rows: visual.stages.map(({ label, count }) => [label, String(count), words([visual.cohort, visual.period])]) };
  if (visual.kind === 'kpi') return { header: ['Measure', 'Value', 'Period / basis', 'Baseline / detail'],
    rows: visual.metrics.map(({ label, value, unit, period, basis, baseline, detail }) => [
      label, `${value} ${unit}`, words([period, basis]), words([baseline && `${baseline.label}: ${baseline.value} ${baseline.unit} (${baseline.basis})`, detail]),
    ]) };
  return null;
}
