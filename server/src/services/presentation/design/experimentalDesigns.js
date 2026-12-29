import { createDesignRegistry, DESIGN_CANVAS as canvas } from './designRegistry.js';

const pin = (id) => ({ id, version: 1 });
const font = (preferred, office, weight = 400) => ({ preferred, office, weight });
const scriptFallback = { cjk: 'Microsoft YaHei', japanese: 'Yu Gothic', korean: 'Malgun Gothic', rtl: 'Arial', devanagari: 'Nirmala UI' };
const readability = { bodyFloor: 12, titleFloor: 24, contrast: 4.5, graphicalContrast: 3 };
const dataGrid = { columns: 12, side: 0.48, top: 0.39, bottom: 0.45, gap: 0.18 };
const stageGrid = { columns: 6, side: 0.52, top: 0.46, bottom: 0.43, gap: 0.24 };
const ledgerBudget = { rows: 8, columns: 6 };
const evidenceNative = ['editable-text', 'editable-shape', 'editable-table'];
const sceneNative = ['editable-text', 'editable-shape'];
const plot = pin('plot-ledger');
const comparison = pin('unit-ledgers');
const hero = pin('full-bleed-hero');
const intertitle = pin('quiet-intertitle');

const dataIntelligence = {
  ...pin('data-intelligence'), displayName: 'Data Intelligence', purpose: 'Quantitative readouts and financial evidence.',
  color: { background: 'F4F8F7', ink: '102A31', accent: '007969', secondary: '4F6667', negative: 'A03E35', field: 'FFFFFF' },
  typography: { display: font('IBM Plex Sans', 'Arial', 700), body: font('IBM Plex Sans', 'Arial'),
    caption: font('IBM Plex Sans', 'Arial'), evidence: font('IBM Plex Mono', 'Consolas'),
    scriptFallback, scale: [39, 34, 26, 15, 11, 10], lineSpacing: 1.16 },
  grid: dataGrid, spacing: [0.08, 0.16, 0.32, 0.56], background: 'solid',
  preferences: [plot, comparison],
  chart: { grid: 'D2DDDB', series: ['007969', '102A31'] },
  table: { border: 'CFDDDB', stripe: 'E8EFEE' },
  diagram: { rule: '4F6667', weight: 0.75 }, image: { treatment: 'none', max: 0 },
  citation: { points: 10, align: 'left' }, density: { ...ledgerBudget, words: 65 }, readability,
  capabilities: [...evidenceNative, 'editable-chart-workbook'],
};

const cinematic = {
  ...pin('cinematic'), displayName: 'Cinematic', purpose: 'Product reveals and quiet keynote intertitles.',
  color: { background: '10100F', ink: 'F9EFE0', accent: 'E9A15F', secondary: 'B8ADA0', field: '161412' },
  typography: { display: font('Space Grotesk', 'Arial', 700), body: font('Manrope', 'Arial'),
    caption: font('Manrope', 'Arial'), evidence: font('Manrope', 'Arial'),
    scriptFallback, scale: [56, 46, 30, 18, 12, 10], lineSpacing: 1.14 },
  grid: stageGrid, spacing: [0.14, 0.28, 0.56, 0.84], background: 'solid-or-scene',
  preferences: [hero, intertitle],
  chart: { grid: 'B8ADA0', series: ['E9A15F'] }, table: { border: 'B8ADA0', stripe: '161412' },
  diagram: { rule: 'E9A15F', weight: 1 }, image: { treatment: 'edge-cover', max: 1 },
  citation: { points: 10, align: 'left' }, density: { rows: 1, columns: 1, words: 30 }, readability,
  capabilities: [...sceneNative, 'editable-picture'],
};

function columns(grid, start, count, y, h) {
  const column = (canvas.width - 2 * grid.side - (grid.columns - 1) * grid.gap) / grid.columns;
  return { x: grid.side + start * (column + grid.gap), y, w: count * column + (count - 1) * grid.gap, h };
}
const slot = (name, kind, box, required = false) => ({ name, kind, box, required });
const dataBox = (y, h) => columns(dataGrid, 0, 12, y, h);
const evidenceLayout = {
  types: ['chart'], gridColumns: dataGrid.columns, density: ledgerBudget, overlaps: [], bleed: [], asset: 'none',
  overrides: { title: dataBox(0.26, 0.74), subtitle: dataBox(0.98, 0.41), bodyContent: dataBox(4.58, 0.46) },
};
function evidenceSlots(primary, count) {
  return [
    slot('title', 'text', dataBox(dataGrid.top, 0.6), true),
    slot('subtitle', 'text', dataBox(1.01, 0.33)),
    slot('plot-label', 'text', columns(dataGrid, 0, count, 1.39, 0.38), true),
    slot(primary, primary === 'chart' ? 'chart' : 'table', columns(dataGrid, 0, count, 1.78, 2.68), true),
    slot('ledger-label', 'text', columns(dataGrid, count, 12 - count, 1.39, 0.38), true),
    slot('table', 'table', columns(dataGrid, count, 12 - count, 1.78, 2.68), true),
    slot('accent', 'shape', dataBox(4.51, 0.014)),
    slot('bodyContent', 'text', dataBox(4.58, 0.24)),
    slot('keyPoints', 'text', dataBox(4.83, 0.22)),
    slot('footer', 'text', dataBox(5.08, 0.29)),
    slot('diagnostic', 'text', dataBox(5.38, 0.20)),
  ];
}

const full = { x: 0, y: 0, w: canvas.width, h: canvas.height };
const stageBox = (y, h) => columns(stageGrid, 0, 6, y, h);
const sceneLayout = {
  types: ['title', 'image'], gridColumns: stageGrid.columns, density: { rows: 1, columns: 1 },
};
function sceneSlots(hasImage) {
  return [
    ...(hasImage ? [
      slot('hero', 'image', full, true),
      slot('headline-band', 'shape', { ...full, h: 2.04 }),
      slot('credit-band', 'shape', { ...full, y: 4.79, h: 0.835 }),
    ] : []),
    slot('accent', 'shape', { x: stageGrid.side, y: hasImage ? 0.27 : 1.82, w: 0.66, h: 0.035 }),
    slot('title', 'text', stageBox(hasImage ? stageGrid.top : 2.06, hasImage ? 1.04 : 1.09), true),
    slot('subtitle', 'text', stageBox(hasImage ? 1.51 : 3.2, 0.4)),
    slot('bodyContent', 'text', stageBox(4.86, 0.22)),
    slot('keyPoints', 'text', stageBox(5.09, 0.2)),
    slot('credit', 'text', columns(stageGrid, 4, 2, 5.40, 0.21)),
    slot('footer', 'text', columns(stageGrid, 0, hasImage ? 4 : 6, 5.31, 0.29)),
    slot('diagnostic', 'text', stageBox(4.54, 0.24)),
  ];
}
const sceneOverrides = (hasImage) => ({
  title: stageBox(hasImage ? 0.34 : 1.95, 1.22),
  subtitle: stageBox(hasImage ? 1.47 : 3.15, 0.53),
  bodyContent: stageBox(4.80, 0.29),
});

export const designRegistry = createDesignRegistry({
  themes: [dataIntelligence, cinematic],
  layouts: [
    { ...evidenceLayout, ...plot, composition: 'chart-ledger', slots: evidenceSlots('chart', 8), fallback: comparison,
      native: [...evidenceNative, 'editable-chart-workbook'] },
    { ...evidenceLayout, ...comparison, composition: 'value-ledgers',
      slots: evidenceSlots('alternate-table', 6), fallback: null, native: evidenceNative },
    { ...sceneLayout, ...hero, composition: 'photo-reveal', slots: sceneSlots(true), overrides: sceneOverrides(true), fallback: intertitle,
      asset: 'pinned-picture', bleed: ['hero'],
      overlaps: [
        ...['headline-band', 'credit-band', 'accent', 'title', 'subtitle', 'bodyContent', 'keyPoints', 'credit', 'footer', 'diagnostic']
          .map((slotName) => ['hero', slotName]),
        ...['accent', 'title', 'subtitle'].map((slotName) => ['headline-band', slotName]),
        ...['bodyContent', 'keyPoints', 'credit', 'footer'].map((slotName) => ['credit-band', slotName]),
      ], native: [...sceneNative, 'editable-picture'] },
    { ...sceneLayout, ...intertitle, composition: 'intertitle', slots: sceneSlots(false), overrides: sceneOverrides(false), fallback: null,
      asset: 'none', bleed: [], overlaps: [], native: sceneNative },
  ],
});

export const sceneAsset = Object.freeze({
  id: 'repair-lamp', version: 1, width: 1280, height: 900,
  alt: 'Amber light falls across a portable repair lamp and its workbench.',
  credit: 'SlideForge · original illustration',
});
