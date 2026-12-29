import { containsBox, DESIGN_CANVAS } from './designRegistry.js';
import { fontAdvances } from './premium/fontAdvances.js';

const scripts = [
  ['japanese', /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ['korean', /\p{Script=Hangul}/u],
  ['cjk', /\p{Script=Han}/u],
  ['rtl', /[\p{Script=Arabic}\p{Script=Hebrew}]/u],
  ['devanagari', /\p{Script=Devanagari}/u],
];
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const graphemes = new Intl.Segmenter('und', { granularity: 'grapheme' });
export const inkPt = 72;
export const isNumber = (value) => /^[+\u2212-]?(?:\d[\d,.]*)(?:\s*[%A-Z]+)?$/i.test(value);

export function typeFor(theme, role, text) {
  const policy = theme.typography[role];
  const script = scripts.find(([, pattern]) => pattern.test(text))?.[0] ?? 'default';
  return {
    preferred: policy.preferred, face: theme.typography.scriptFallback[script] ?? policy.office,
    weight: policy.weight, script, direction: script === 'rtl' ? 'rtl' : 'ltr',
    ...(script === 'default' && policy.fallback && { fallback: policy.fallback }),
  };
}

// Pinned conservative advance estimates; Office and Chromium get the same line breaks.
export function advance(text, typography) {
  const cuts = typography.fallback && fontAdvances[`${typography.face}/${typography.weight}`];
  let em = 0;
  for (const { segment: character } of graphemes.segment(text)) {
    const code = character.charCodeAt(0);
    if (cuts && character.length === 1 && code >= 32 && code < 127) em += cuts[code - 32] * .00105;
    else if (cjk.test(character) || /\p{Extended_Pictographic}/u.test(character)) em += 1.10;
    else if (/^\s$/u.test(character)) em += 0.35;
    else if (typography.face === 'Consolas' || typography.face === 'IBM Plex Mono' || typography.script !== 'default') em += 0.67;
    else if (/^[ilI.,:;'!|]$/.test(character)) em += 0.35;
    else if (/^[MW@%]$/.test(character)) em += 0.99;
    else em += typography.weight === 700 ? 0.68 : 0.64;
  }
  return em;
}

export function fitText(value, box, typography, size, floor, spacing) {
  const paragraphs = value.replace(/\r\n?/g, '\n').split('\n').map((paragraph) =>
    paragraph.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|\s+|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu)
      ?.map((token) => ({ token, em: advance(token, typography) })) ?? []);
  for (let points = size; points >= floor; points -= 1) {
    const width = box.w * inkPt * 0.97 / points;
    const leading = Math.ceil(points * spacing * 10) / 10;
    const lines = [];
    let tooWide = false;
    for (const tokens of paragraphs) {
      let line = '';
      let used = 0;
      for (const { token, em } of tokens) {
        if (!line && /^\s+$/u.test(token)) continue;
        if (used + em > width) {
          if (/^\s+$/u.test(token)) continue;
          if (line) lines.push(line.trimEnd());
          line = '';
          used = 0;
        }
        if (em > width) tooWide = true;
        line += token;
        used += em;
      }
      lines.push(line.trimEnd());
    }
    if (!tooWide && lines.length * leading <= box.h * inkPt) {
      return { status: points === size ? 'fit' : 'reduced', lines, points, leading };
    }
  }
  return { status: 'overflow', lines: [], points: floor, leading: Math.ceil(floor * spacing * 10) / 10 };
}

export function resolveCrop(asset, focal, box) {
  const scale = Math.max(box.w / asset.width, box.h / asset.height);
  const w = asset.width * scale;
  const h = asset.height * scale;
  return {
    x: Math.max(0, Math.min(w - box.w, focal.x * w - box.w / 2)),
    y: Math.max(0, Math.min(h - box.h, focal.y * h - box.h / 2)),
    w, h,
  };
}

export function absolutePlacement(box) {
  return {
    x: box.x * DESIGN_CANVAS.width, y: box.y * DESIGN_CANVAS.height,
    w: box.w * DESIGN_CANVAS.width, h: box.h * DESIGN_CANVAS.height,
  };
}

export function incompatibleOverrides(slide, layout) {
  return Object.entries(slide.textPlacement ?? {}).flatMap(([field, box]) => {
    const region = layout.overrides[field];
    return !region || !(box.w > 0 && box.h > 0) || !containsBox(absolutePlacement(box), region) ? [field] : [];
  });
}
