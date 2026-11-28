/**
 * Text elements — every editable text box on a slide.
 *
 * Text is added as real PowerPoint text runs (never as an image), so titles,
 * subtitles, bullets and numbered lists stay editable in PowerPoint, Google
 * Slides and LibreOffice. Sizing is decided by `pptxHelpers.fitText` /
 * `fitBulletList` before anything is placed, and any content that could not
 * fit is reported back to the renderer as a warning.
 */
import { fitText, fitBulletList, normalizeText } from '../pptxHelpers.js';
import { TYPE } from '../pptxLayoutEngine.js';

/**
 * Add one fitted text box.
 *
 * @param {object} slide PptxGenJS slide
 * @param {{ text: string, box: object, theme: object, fontSize?: number,
 *           fontFace?: string, color?: string, bold?: boolean,
 *           italic?: boolean, align?: string, valign?: string,
 *           maxLines?: number, minFontSize?: number }} spec
 * @returns {{ fontSize: number, overflow: boolean, truncated: boolean }}
 */
export function addText(slide, spec) {
  const {
    text,
    box,
    theme,
    fontSize = TYPE.body,
    fontFace = theme.fontBody,
    color = theme.text,
    bold = false,
    italic = false,
    align = 'left',
    valign = 'top',
    maxLines = null,
    minFontSize = 8,
    lineSpacing = 1.22,
  } = spec;

  const fitted = fitText({
    text,
    boxWidth: box.w,
    boxHeight: box.h,
    fontSize,
    minFontSize,
    maxLines,
    fontFace,
    lineSpacing,
  });

  slide.addText(fitted.text, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fontSize: fitted.fontSize,
    fontFace,
    color,
    bold,
    italic,
    align,
    valign,
    margin: 0,
    wrap: true,
    lineSpacingMultiple: lineSpacing,
  });

  return { fontSize: fitted.fontSize, overflow: fitted.overflow, truncated: fitted.truncated };
}

/**
 * Add a bullet (or numbered) list fitted to a box.
 *
 * @returns {{ fontSize: number, placed: number, dropped: number, overflow: boolean }}
 */
export function addBullets(slide, spec) {
  const {
    points,
    box,
    theme,
    fontSize = TYPE.body,
    fontFace = theme.fontBody,
    color = theme.text,
    ordered = false,
    maxItems = 8,
    minFontSize = 9,
    bulletColor = theme.secondary,
  } = spec;

  const fitted = fitBulletList(points, {
    boxWidth: box.w,
    boxHeight: box.h,
    fontSize,
    minFontSize,
    maxItems,
    fontFace,
  });

  const runs = fitted.items.map((item, index) => ({
    text: item.text,
    options: {
      bullet: ordered ? { type: 'number' } : true,
      breakLine: index < fitted.items.length - 1,
      color: bulletColor,
    },
  }));

  slide.addText(runs, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fontSize: fitted.fontSize,
    fontFace,
    color,
    valign: 'top',
    margin: 0,
    wrap: true,
    lineSpacingMultiple: 1.2,
    indent: 0.16,
  });

  return {
    fontSize: fitted.fontSize,
    placed: fitted.items.length,
    dropped: fitted.dropped,
    overflow: fitted.overflow,
  };
}

/**
 * A single fitted paragraph — used for body copy, insights and appendix
 * text. Returns the fit report so callers can warn on overflow.
 */
export function addParagraph(slide, spec) {
  return addText(slide, { fontSize: TYPE.body, ...spec });
}

/** Small uppercase-style kicker/eyebrow label above a title. */
export function addKicker(slide, { text, box, theme }) {
  return addText(slide, {
    text: normalizeText(text).toUpperCase(),
    box,
    theme,
    fontSize: TYPE.kicker,
    fontFace: theme.fontBody,
    color: theme.secondary,
    bold: true,
    maxLines: 1,
    minFontSize: 8,
  });
}

export default { addText, addBullets, addParagraph, addKicker };
