import { z } from 'zod';
import { premiumWaves } from '../design/premium/packages.js';
import { advancedLayouts, advancedRegistry } from '../design/advanced/catalog.js';
import { versionPin } from '../design/designRegistry.js';
import { pictureLayouts } from '../design/pictureLayouts.js';
import { THEME_IDS } from '../pptx/pptxTheme.js';

export const DESIGN_RECOMMENDATION_VERSION = 'design-2';
export const DESIGN_LIMITS = Object.freeze({
  batchSlides: 12, candidatesPerSlide: 6, slides: 60, promptBytes: 24 * 1024,
  responseBytes: 8 * 1024, outputTokens: 1800, attempts: 2, deadlineMs: 75_000,
  lifetimeMs: 30 * 60_000, previewBytes: 500 * 1024,
});
export const premiumThemeIds = Object.freeze(premiumWaves.flat());
export const themePin = (id) => ({ id, version: ['cinematic', 'data-intelligence'].includes(id) ? 3 : 2 });
export const themeOptions = premiumThemeIds.map((id) => {
  const theme = advancedRegistry.theme(themePin(id));
  return { id, version: theme.version, name: theme.displayName, purpose: theme.purpose,
    wordsPerSlide: theme.density.words, tableRows: theme.density.rows,
    pictureTreatments: pictureLayouts(themePin(id), 'image').length + advancedLayouts(themePin(id), 'image')
      .filter(({ asset }) => asset === 'pinned-picture').length };
});
const theme = z.enum(premiumThemeIds);
const standardTheme = z.enum(THEME_IDS);
const text = (limit) => z.string().trim().min(1).max(limit);
const purpose = z.enum(['inform', 'decide', 'persuade', 'teach', 'showcase', 'report', 'explore']);
const preference = z.strictObject({
  purpose: purpose.optional(),
  subject: text(120).optional(),
  tone: z.enum(['neutral', 'technical', 'editorial', 'expressive']).optional(),
  formality: z.enum(['formal', 'conversational']).optional(),
  density: z.enum(['concise', 'balanced', 'detailed']).optional(),
  visualPreference: z.enum(['balanced', 'typographic', 'imagery', 'data']).optional(),
  constraints: z.array(text(100)).max(4).optional(),
  allowSourcePictures: z.boolean().optional(),
  allowContinuation: z.boolean().optional(),
  keepLayouts: z.boolean().optional(),
});
export const designRequestSchema = z.strictObject({
  mode: z.enum(['standard', 'automatic', 'preferred']),
  preferredTheme: theme.optional(),
  standardTheme: standardTheme.optional(),
  brief: preference.optional(),
}).refine(({ mode, preferredTheme, standardTheme, brief }) =>
  (mode === 'preferred') === Boolean(preferredTheme) && (mode === 'standard' ? !brief : !standardTheme),
'Select a premium theme for preferred mode, or a standard palette for standard mode.');

const planVersion = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1);
const slideNumber = z.number().int().min(1).max(DESIGN_LIMITS.slides);
const manual = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('theme'), theme: z.union([theme, standardTheme]) }),
  z.strictObject({ kind: z.literal('layout'), slideNumber, layout: versionPin }),
  z.strictObject({ kind: z.literal('variation'), slideNumber,
    typography: z.enum(['theme', 'portable']), accent: z.enum(['theme', 'neutral']),
    density: z.enum(['theme', 'compact', 'spacious']).optional() }),
]);
export const reviewDesignRequestSchema = z.union([z.strictObject({
  planVersion,
  design: designRequestSchema.refine(({ mode }) => mode !== 'standard').default({ mode: 'automatic' }),
  deterministic: z.boolean().optional(),
}), z.strictObject({ planVersion, manual })]);
export const designLayoutQuerySchema = z.strictObject({
  planVersion: z.string().regex(/^(0|[1-9]\d{0,15})$/).transform(Number).pipe(planVersion),
  slideNumber: z.string().regex(/^[1-9]\d?$/).transform(Number).pipe(slideNumber),
});
export const designDecisionSchema = z.strictObject({ planVersion });
export const themeResponseSchema = z.strictObject({
  version: z.literal(1), theme: theme.nullable(), purpose: purpose.nullable(),
  reason: z.enum(['audience', 'purpose', 'density', 'evidence', 'imagery', 'abstain']),
}).refine(({ theme, reason }) => Boolean(theme) !== (reason === 'abstain'));

export const choicesResponseSchema = z.strictObject({
  version: z.literal(1),
  choices: z.array(z.strictObject({
    slide: z.string().regex(/^s(?:[1-9]|[1-5]\d|60)$/),
    candidate: z.string().regex(/^c[1-6]$/).nullable(),
    reason: z.enum(['fit', 'evidence', 'imagery', 'rhythm', 'continuation', 'abstain']),
  })).max(DESIGN_LIMITS.batchSlides),
}).refine(({ choices }) => new Set(choices.map(({ slide }) => slide)).size === choices.length
  && choices.every(({ candidate, reason }) => Boolean(candidate) !== (reason === 'abstain')));

export const designWritesEnabled = () => process.env.SLIDEFORGE_EXPERIMENTAL_DESIGN_WRITES === '1';
