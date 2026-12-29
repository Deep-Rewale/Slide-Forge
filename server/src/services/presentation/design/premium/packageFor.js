import { columns, makeLayouts, mark, native } from './layouts.js';

const scriptFallback = { cjk: 'Microsoft YaHei', japanese: 'Yu Gothic', korean: 'Malgun Gothic', rtl: 'Arial', devanagari: 'Nirmala UI' };
const font = (preferred, office = 'Arial', weight = 400) => ({ preferred, office, weight });
export const sans = (family) => font(family, 'Arial', 700);
export const serif = (family) => font(family, 'Georgia');
export const mono = font('IBM Plex Mono', 'Consolas');

export function packageFor(definition, designFrames) {
  const { id, name, version = 1, purpose, palette, type, scale, spacing, grid, budget,
    chartStyle, tableStyle, treatment = 'inset-cover', lineSpacing = 1.16 } = definition;
  const [background, ink, accent, secondary, field = background, negative] = palette;
  const [display, body, evidence = font(body)] = type;
  const [columnCount, side, top, bottom, gap, bands] = grid;
  const [words, rows, cols] = budget;
  const theme = {
    id, version, displayName: name, purpose,
    color: { background, ink, accent, secondary, field, ...(negative && { negative }) },
    typography: { display, body: font(body), caption: font(body), evidence, scriptFallback, scale, lineSpacing },
    spacing,
    grid: { columns: columnCount, side, top, bottom, gap, ...(bands && { bands }) },
    background: treatment === 'edge-cover' ? 'solid-or-scene' : 'solid',
    chart: { grid: chartStyle[0], series: chartStyle.slice(1) },
    table: { border: tableStyle[0], stripe: tableStyle[1] },
    diagram: { rule: accent, weight: 0.75 },
    image: { treatment, max: treatment === 'none' ? 0 : 1 },
    citation: { points: scale[5], align: definition.citation ?? 'left' },
    density: { words, rows, columns: cols },
    readability: { bodyFloor: 14, titleFloor: 24, contrast: 4.5, graphicalContrast: 3 },
    capabilities: native,
  };
  const region = columns(theme.grid);
  const full = (y, h) => region(0, columnCount, y, h);
  const rule = (box, fill = accent) => mark(box, fill, 'line');
  const recipe = designFrames({ theme, g: region, full, rule });
  const layouts = makeLayouts(theme, recipe);
  return { theme: { ...theme, preferences: layouts.map(({ id, version }) => ({ id, version })) }, layouts, recipe };
}
