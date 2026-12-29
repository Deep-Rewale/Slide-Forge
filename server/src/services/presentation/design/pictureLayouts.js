import { createDesignRegistry } from './designRegistry.js';
import { advancedRegistry } from './advanced/catalog.js';
import { premiumWaves } from './premium/packages.js';
import { visualizationRegistry } from './visualization/catalog.js';

const layouts = [], themes = [];
export const pictureLayoutPin = (theme, family) => ({ id: `g-${theme.id}-${family}`, version: 1 });
const splitBox = ({ x, w }, offset, width, y, h) => ({ x: x + w * offset, y, w: w * width, h });

for (const id of premiumWaves.flat()) {
  const pin = { id, version: ['cinematic', 'data-intelligence'].includes(id) ? 3 : 2 };
  const theme = advancedRegistry.theme(pin);
  const reading = advancedRegistry.layout({ id: `e-${id}-reading`, version: 1 });
  const band = reading.slots.find(({ name }) => name === 'flow').box;
  const titleBand = reading.slots.filter(({ name }) => !['flow', 'mark-1'].includes(name));
  const diptych = pictureLayoutPin(pin, 'diptych');
  const exhibit = pictureLayoutPin(pin, 'exhibit');
  themes.push({ ...theme, preferences: [diptych, exhibit, { id: reading.id, version: reading.version }] });
  layouts.push(reading);
  function slot(name, kind, offset, width, y, h, required = false) {
    return { name, kind, required, box: splitBox(band, offset, width, y, h) };
  }
  layouts.push({
    ...reading, ...diptych, types: ['comparison', 'image', 'text'],
    slots: [...titleBand,
      slot('hero', 'image', 0, .48, 1.97, 2.42, true), slot('hero-secondary', 'image', .52, .48, 1.97, 2.42, true),
      slot('credit', 'text', 0, .48, 4.49, .47), slot('credit-secondary', 'text', .52, .48, 4.49, .47)],
    asset: 'pinned-picture', fallback: { id: reading.id, version: reading.version }, native: ['editable-text', 'editable-picture'],
    presentation: { ...reading.presentation, label: 'Source picture comparison', treatment: 'shared' },
    advanced: { family: 'picture-diptych', rhythm: 'paired-images', requirements: ['picture', 'second-picture'] },
  }, {
    ...reading, ...exhibit, types: ['chart', 'table', 'executive-summary', 'appendix', 'image', 'text', 'comparison'],
    slots: [...titleBand, slot('hero', 'image', .624, .376, 2.05, 2.35, true), slot('credit', 'text', .624, .376, 4.48, .50),
      slot('plot-label', 'text', 0, .59, 1.94, .30), slot('chart', 'chart', 0, .59, 2.30, 2.62),
      slot('table', 'table', 0, .59, 2.30, 2.62), slot('flow', 'text', 0, .59, 2.15, 2.76)],
    // Chart, table and narrative are mutually exclusive in this supporting region.
    asset: 'pinned-picture', fallback: { id: reading.id, version: reading.version },
    native: ['editable-text', 'editable-picture', 'editable-chart-workbook', 'editable-table'],
    advanced: { family: 'picture-exhibit', rhythm: 'image-split', requirements: ['picture'],
      alternate: [['flow', 'chart', 'table']] },
    presentation: { ...reading.presentation, label: 'Source picture and supporting material', treatment: 'shared' },
  });
}

const registered = createDesignRegistry({ themes, layouts });
export const pictureRegistry = Object.freeze({
  theme: advancedRegistry.theme,
  layout: (pin) => registered.layout(pin) ?? visualizationRegistry.layout(pin),
  supports: (theme, pin, type) => registered.supports(theme, pin, type) || visualizationRegistry.supports(theme, pin, type),
});
export function pictureLayouts(theme, type) {
  return ['diptych', 'exhibit'].map((family) => pictureLayoutPin(theme, family))
    .filter((pin) => registered.supports(theme, pin, type)).map(registered.layout);
}
