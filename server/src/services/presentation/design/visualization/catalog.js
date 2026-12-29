import { PLAN_SLIDE_TYPES } from '../../../../config/constants.js';
import { createDesignRegistry } from '../designRegistry.js';
import { advancedLayouts, advancedRegistry } from '../advanced/catalog.js';
import { premiumWaves } from '../premium/packages.js';

const frames = [], themes = [];
export const visualFrame = (theme, version = 1) => ({ id: `f-${theme.id}-visual`, version });
for (const id of premiumWaves.flat()) {
  const pin = { id, version: ['cinematic', 'data-intelligence'].includes(id) ? 3 : 2 };
  const theme = advancedRegistry.theme(pin);
  const reading = advancedLayouts(pin, 'text').find(({ advanced }) => advanced.family === 'reading');
  const frame = visualFrame(pin);
  const clear = visualFrame(pin, 2);
  themes.push({ ...theme, preferences: [frame, clear] });
  const shared = {
    ...reading, ...frame, types: PLAN_SLIDE_TYPES,
    native: ['editable-text', 'editable-shape', 'editable-table'],
    advanced: { family: 'visualization', rhythm: 'visualization', requirements: [] },
    presentation: { ...reading.presentation, label: 'Structured visualization', treatment: 'shared' },
  };
  frames.push(shared, { ...shared, ...clear,
    presentation: { ...shared.presentation, label: 'Structured visualization · clear links' } });
}
const framesRegistry = createDesignRegistry({ themes, layouts: frames });

export const visualizationRegistry = Object.freeze({
  theme: advancedRegistry.theme,
  layout: (pin) => framesRegistry.layout(pin) ?? advancedRegistry.layout(pin),
  supports: (theme, pin, type) => framesRegistry.supports(theme, pin, type) || advancedRegistry.supports(theme, pin, type),
});
