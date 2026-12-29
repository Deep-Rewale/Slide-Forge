import { contrast } from '../designRegistry.js';
import { premiumRegistry } from '../premium/packages.js';

// New pins for short narrative bookends. The existing reading and fallback
// catalogs intentionally do not treat these frames as transient substitutes.
const treatments = {
  boardroom: { opening: ['Strategy docket', .68, 1.04, 7.5, 54, 'side'], conclusion: ['Decision docket', .68, .89, 8.3, 46, 'bottom'] },
  'obsidian-systems': { opening: ['System boundary', .8, 1.44, 7.3, 60, 'rail'], conclusion: ['Release gate', .8, 1.10, 8.4, 48, 'rail'] },
  venture: { opening: ['Thesis plate', .68, 1.15, 7.3, 62, 'shape'], conclusion: ['Investment ask', .67, .94, 8.3, 52, 'side'] },
  dispatch: { opening: ['Edition masthead', .65, .78, 8.7, 62, 'rule'], conclusion: ['Editor’s last word', 1.2, 1.15, 7.6, 51, 'center'] },
  'data-intelligence': { opening: ['Reporting window', .64, .94, 8.4, 50, 'bottom'], conclusion: ['Operating outlook', .72, .90, 8.4, 46, 'rule'] },
  'studio-pop': { opening: ['Studio poster', .66, 1.61, 7.1, 65, 'shape'], conclusion: ['Next edition', .68, .81, 7.2, 53, 'shape'] },
  'research-folio': { opening: ['Study frontispiece', 1.12, 1.18, 7.8, 58, 'rail'], conclusion: ['Finding and follow-up', .65, .95, 8.6, 48, 'bottom'] },
  cinematic: { opening: ['Opening title', .86, 1.37, 8.28, 67, 'center'], conclusion: ['Final title', .88, 1.10, 8.24, 52, 'center'] },
  'swiss-grid': { opening: ['Modular title', 1.54, 1.28, 7.7, 63, 'rail'], conclusion: ['Modular decision', 1.55, 1.03, 7.6, 50, 'rail'] },
  atelier: { opening: ['Collection frontispiece', .96, 1.35, 8.25, 62, 'right'], conclusion: ['Collection invitation', .94, .97, 8.1, 53, 'right'] },
  'campaign-signal': { opening: ['Campaign lead', .68, 1.16, 7.4, 60, 'triangle'], conclusion: ['Next experiment', .70, .89, 8.5, 50, 'bottom'] },
};

const box = (x, y, w, h) => ({ x, y, w, h });
const text = (name, box, options) => ({ name, kind: 'text', box, required: name === 'title', ...options });
const mark = (box, fill, geometry = 'rect') => ({ name: 'mark-1', kind: 'shape', required: false, box, mark: { fill, geometry } });
const types = { opening: 'title', conclusion: 'conclusion', plot: 'chart' };

export function signatureFrames(theme) {
  const frames = Object.entries(treatments[theme.id]).map(([role, [label, x, y, width, points, motif]]) => {
    const type = types[role];
    const source = premiumRegistry.layout({ id: `${theme.id}-${type}`, version: 2 }).presentation;
    const published = theme.id === 'boardroom' && role === 'opening'
      ? { ...source, background: theme.color.ink, ink: theme.color.background, secondary: theme.color.background } : source;
    const signal = contrast(theme.color.accent, published.background) >= 4.5 ? theme.color.accent : published.ink;
    const align = motif === 'right' ? 'right' : motif === 'center' ? 'center' : 'left';
    const closing = role === 'conclusion';
    const flowY = closing ? 3.17 : 3.87;
    const titleHeight = closing ? 1.55 : motif === 'shape' && theme.id === 'studio-pop' ? 1.91 : 2.05;
    const subY = Math.min(y + titleHeight + .10, flowY - .57);
    const fill = theme.id === 'boardroom' && role === 'opening' || contrast(theme.color.accent, published.background) >= 3
      ? theme.color.accent : theme.table.border;
    const shape = {
      rail: () => mark(box(.38, .54, .07, 4.34), fill),
      side: () => mark(box(9.38, 0, .62, 5.625), fill),
      bottom: () => mark(box(0, 5.45, 10, .175), fill),
      rule: () => mark(box(x, .66, width, .018), fill, 'line'),
      center: () => mark(box(4.64, .83, .72, .022), fill, 'line'),
      right: () => mark(box(7.62, .75, 1.4, .016), fill, 'line'),
      shape: () => mark(box(8.20, .55, .95, .95), fill, theme.id === 'venture' ? 'hexagon' : 'ellipse'),
      triangle: () => mark(box(8.42, .74, .78, .64), fill, 'triangle'),
    }[motif]();
    const title = box(x, y, width, Math.min(titleHeight, subY - y - .06));
    const slots = [
      text('eyebrow', box(x, .33, width, .25), { align }),
      shape,
      text('title', title, { points, align }),
      text('subtitle', box(x, subY, width, .51), { align }),
      text('flow', box(x, flowY, width, 4.93 - flowY), { align }),
      text('footer', box(x, 5.04, width, .28), { align }),
      text('diagnostic', box(x, 5.33, width, .22), { align }),
    ];
    return {
      id: `j-${theme.id}-${role}`, version: 1, composition: 'advanced', types: [type],
      gridColumns: theme.grid.columns, slots, overrides: { title, subtitle: slots[3].box },
      overlaps: [], bleed: [], asset: 'none', density: { rows: theme.density.rows, columns: theme.density.columns },
      fallback: { id: `e-${theme.id}-reading`, version: 1 }, native: ['editable-text', 'editable-shape'],
      presentation: { ...published, signal, label, emphasis: closing ? 'section' : 'display' },
      advanced: { family: 'signature', rhythm: closing ? 'signature-close' : 'signature-open', requirements: ['short-title'] },
    };
  });
  const { background, ink, secondary, accent } = theme.color;
  const signal = contrast(accent, background) >= 4.5 ? accent : ink;
  const side = theme.grid.side;
  const full = (y, h) => box(side, y, 10 - side * 2, h);
  const title = full(.68, .72);
  const subtitle = full(1.45, .40);
  const slots = [
    text('eyebrow', full(.34, .25)),
    text('title', title, { points: 34 }),
    text('subtitle', subtitle),
    mark(full(1.92, .018), signal, 'line'),
    text('plot-label', full(2.01, .30)),
    { name: 'chart', kind: 'chart', required: true, box: full(2.34, 2.56) },
    text('footer', full(5.02, .28)),
    text('diagnostic', full(5.37, .22)),
  ];
  const plot = {
    id: `j-${theme.id}-plot`, version: 1, composition: 'advanced', types: [types.plot],
    gridColumns: theme.grid.columns, slots, overrides: { title, subtitle },
    overlaps: [], bleed: [], asset: 'none', density: { rows: theme.density.rows, columns: theme.density.columns },
    fallback: { id: `e-${theme.id}-ledger`, version: 1 }, native: ['editable-text', 'editable-shape', 'editable-chart-workbook'],
    presentation: { background, ink, secondary, signal, label: 'Full-width evidence plot', emphasis: 'content',
      density: theme.density.words, treatment: 'shared' },
    advanced: { family: 'wide-plot', rhythm: 'wide-plot', requirements: ['chart'] },
  };
  frames.push(plot);
  if (['boardroom', 'data-intelligence'].includes(theme.id)) {
    frames.push({ ...plot, version: 2,
      presentation: { ...plot.presentation, label: 'Full-width plot · higher contrast' },
      advanced: { ...plot.advanced, twoSeries: [theme.chart.series[0], ink] } });
  }
  return frames;
}
