import { contrast, createDesignRegistry } from '../designRegistry.js';
import { premiumRegistry } from '../premium/packages.js';
import { families, framesFor } from './families.js';
import { signatureFrames } from './signature.js';

const settings = {
  boardroom: { families: 'statement article columns pair options matrix measure strip plot evidence rail register product figure', article: .55, figure: .61, poster: 59 },
  'obsidian-systems': { families: 'statement article columns figure product pair matrix plot dashboard evidence rail alternating register', article: .45, figure: .58, poster: 63, reverse: true },
  venture: { families: 'statement columns case pair options figure product measure strip plot sequence register', article: .60, figure: .53, poster: 66 },
  dispatch: { families: 'statement article columns quote figure portrait diptych case pair plot rail register', article: .61, figure: .65, poster: 64, serif: true },
  'data-intelligence': { version: 3, families: 'article columns pair matrix measure strip plot evidence dashboard sequence rail register figure', article: .39, figure: .55, plot: .61, poster: 57 },
  'studio-pop': { families: 'statement columns quote figure portrait diptych product case pair measure plot sequence alternating register', article: .58, figure: .65, poster: 72, specimen: true, reverse: true },
  'research-folio': { families: 'article columns quote figure portrait diptych case pair matrix plot evidence rail register', article: .58, figure: .63, poster: 61, serif: true },
  cinematic: { version: 3, families: 'statement quote reveal figure portrait product measure plot sequence register', article: .55, figure: .65, poster: 70, center: true },
  'swiss-grid': { families: 'statement article columns quote figure diptych pair matrix strip plot sequence rail alternating register', article: .46, figure: .55, poster: 69, offset: .16 },
  atelier: { families: 'statement article quote figure portrait diptych product measure matrix plot register', article: .55, figure: .56, poster: 68, serif: true, reverse: true, specimen: true, offset: .07 },
  'campaign-signal': { families: 'statement article columns figure diptych product case pair options strip plot dashboard sequence alternating register', article: .59, figure: .56, poster: 64, reverse: true },
};

const nativeByKind = new Map([
  ['text', 'editable-text'], ['shape', 'editable-shape'], ['image', 'editable-picture'],
  ['chart', 'editable-chart-workbook'], ['table', 'editable-table'],
]);
const pin = (theme, family) => ({ id: `e-${theme.id}-${family}`, version: 1 });
const familyIds = new Map();
const themes = [];
const layouts = [];

for (const [id, adaptation] of Object.entries(settings)) {
  const theme = premiumRegistry.theme({ id, version: adaptation.version ?? 2 });
  const chosen = [...adaptation.families.split(' '), 'ledger', 'reading'];
  familyIds.set(id, Object.freeze(chosen));
  const signature = signatureFrames(theme);
  themes.push({ ...theme, preferences: [...chosen.map((name) => pin(theme, name)),
    ...signature.map(({ id, version }) => ({ id, version }))] });
  layouts.push(...signature);
  const traits = { offset: 0, plot: .65, ...adaptation, soft: theme.table.border };
  for (const name of chosen) {
    const definition = families[name];
    const {
      slots, surface, overlaps = [], bleed = [], sequence, marksForSequence, alternate,
    } = framesFor(definition, theme, traits);
    const { background, ink } = surface;
    const signal = contrast(background, surface.signal) >= 4.5 ? surface.signal : ink;
    const layout = {
      ...pin(theme, name),
      composition: 'advanced',
      types: definition.types,
      gridColumns: theme.grid.columns,
      slots,
      overrides: Object.fromEntries(slots.filter(({ name }) => ['title', 'subtitle', 'bodyContent'].includes(name))
        .map(({ name, box }) => [name, box])),
      overlaps, bleed,
      asset: slots.some(({ name }) => name === 'hero') ? 'pinned-picture' : 'none',
      density: { rows: theme.density.rows, columns: theme.density.columns },
      fallback: definition.terminal ? null : pin(theme, definition.fallback ?? 'reading'),
      native: [...new Set(slots.map(({ kind }) => nativeByKind.get(kind)))],
      presentation: { ...surface, signal, label: definition.label, emphasis: 'content',
        density: theme.density.words, treatment: definition.terminal ? 'fallback' : 'shared' },
      advanced: {
        family: name, rhythm: definition.rhythm, requirements: definition.requirements,
        ...(sequence && { sequence, sequenceInk: marksForSequence }),
        ...(alternate && { alternate }),
      },
    };
    layouts.push(layout);
  }
}

const registered = createDesignRegistry({ themes, layouts });

// Theme tokens retain their published D.1 record; Stage E only adds its own layout index.
export const advancedRegistry = Object.freeze({
  ...registered,
  theme: (pin) => registered.theme(pin) && premiumRegistry.theme(pin),
});

export function advancedLayouts(theme, type) {
  return (familyIds.get(theme.id) ?? []).map((name) => pin(theme, name))
    .filter((layout) => advancedRegistry.supports(theme, layout, type))
    .map(advancedRegistry.layout);
}

export function signatureLayouts(theme, type) {
  const role = { title: 'opening', conclusion: 'conclusion', chart: 'plot' }[type];
  if (!role) return [];
  const id = `j-${theme.id}-${role}`;
  return [2, 1].map((version) => ({ id, version }))
    .filter((pin) => advancedRegistry.supports(theme, pin, type))
    .map(advancedRegistry.layout);
}
