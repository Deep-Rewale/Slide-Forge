/**
 * Central theme system (Phase 4).
 *
 * Every colour, font, radius and spacing value used by a slide renderer
 * comes from a theme — renderers never hard-code a hex value or a font
 * name. A theme is a plain, serializable object:
 *
 *   { name, background, primary, secondary, accent, text, mutedText,
 *     fontHeading, fontBody, cornerRadius, spacing }
 *
 * Colours are 6-digit hex WITHOUT '#' (the form PptxGenJS expects).
 * `cornerRadius` and `spacing` are inches.
 *
 * Three professional palettes ship with the app (Professional, Minimal,
 * Dark); `resolveTheme` maps the user-facing `visualStyle` onto one of them
 * deterministically, so the same plan always renders the same deck.
 */
import { mix } from './pptxHelpers.js';

/** The shipped themes. */
export const THEMES = Object.freeze({
  professional: Object.freeze({
    id: 'professional',
    name: 'Professional',
    background: 'FFFFFF',
    primary: '14304A', // deep navy — headings, table headers, panels
    secondary: '3E7CB1', // steel blue — secondary rules, chart series
    accent: 'C8963E', // muted brass — emphasis, section marks
    text: '17202A',
    mutedText: '5F6B76',
    fontHeading: 'Georgia',
    fontBody: 'Calibri',
    cornerRadius: 0.05,
    spacing: 0.3,
  }),
  minimal: Object.freeze({
    id: 'minimal',
    name: 'Minimal',
    background: 'FFFFFF',
    primary: '111111',
    secondary: '6B6B6B',
    accent: '0F766E',
    text: '1A1A1A',
    mutedText: '767676',
    fontHeading: 'Arial',
    fontBody: 'Arial',
    cornerRadius: 0.02,
    spacing: 0.34,
  }),
  dark: Object.freeze({
    id: 'dark',
    name: 'Dark',
    background: '0E1621',
    primary: 'E9EFF6',
    secondary: '7FA8CC',
    accent: 'F2A65A',
    text: 'DFE7EF',
    mutedText: '93A4B8',
    fontHeading: 'Trebuchet MS',
    fontBody: 'Tahoma',
    cornerRadius: 0.05,
    spacing: 0.3,
  }),
});

export const THEME_IDS = Object.freeze(Object.keys(THEMES));

/**
 * `visualStyle` (the user-facing choice on the planning form) → theme id.
 * Deterministic and exhaustive over VISUAL_STYLES: unknown values fall back
 * to `professional` rather than failing a render.
 */
export const STYLE_THEME_MAP = Object.freeze({
  professional: 'professional',
  corporate: 'professional',
  academic: 'professional',
  modern: 'professional',
  minimal: 'minimal',
  clean: 'minimal',
  dark: 'dark',
  creative: 'dark',
});

/**
 * Resolve whatever the caller has (theme id, visual style, full theme
 * object or nothing) into a concrete theme object.
 * @returns {{ id: string, name: string, … }}
 */
export function resolveTheme(input) {
  if (input && typeof input === 'object' && input.background && input.fontBody) {
    return input;
  }
  const key = String(input || '').toLowerCase();
  if (THEMES[key]) return THEMES[key];
  return THEMES[STYLE_THEME_MAP[key] || 'professional'];
}

/** Deterministic chart palette derived from one theme (up to `count` hues). */
export function chartPalette(theme, count = 4) {
  const base = [
    theme.secondary,
    theme.accent,
    mix(theme.primary, theme.secondary, 0.55),
    mix(theme.accent, theme.secondary, 0.5),
    mix(theme.secondary, theme.background, 0.35),
    mix(theme.primary, theme.accent, 0.45),
    mix(theme.mutedText, theme.secondary, 0.5),
    mix(theme.accent, theme.background, 0.4),
  ];
  const palette = [];
  for (let index = 0; index < Math.min(count, base.length); index += 1) {
    palette.push(base[index]);
  }
  return palette;
}

export default { THEMES, THEME_IDS, STYLE_THEME_MAP, resolveTheme, chartPalette };
