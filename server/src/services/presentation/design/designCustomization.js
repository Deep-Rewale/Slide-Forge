import { z } from 'zod';
import { contrast } from './designRegistry.js';

// Only approved variations are persisted; registry packages remain immutable.
export const customizationSchema = z.strictObject({
  version: z.literal(1),
  accent: z.literal('neutral').optional(),
  density: z.enum(['compact', 'spacious']).optional(),
}).refine(({ accent, density }) => Boolean(accent || density));

export const flowSpacing = (design) => ({ compact: .045, spacious: .17 })[design.customization?.density] ?? .095;

export function compositionPalette(layout, design) {
  if (design.customization?.accent !== 'neutral') return layout.presentation;
  const { background, ink, secondary } = layout.presentation;
  return { ...layout.presentation, signal: contrast(background, secondary) >= 4.5 ? secondary : ink };
}
