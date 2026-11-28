/**
 * Shape elements — panels, accent bars, badges and dividers.
 *
 * Shapes are native PowerPoint shapes (`roundRect`, `rect`, `line`, `ellipse`,
 * `chevron`), so they remain editable. All fills/strokes are derived from
 * the theme: `panel` blends the theme background toward the primary colour,
 * which gives a light card on light themes and a raised card on dark ones.
 */
import { mix, stripHash } from '../pptxHelpers.js';

/**
 * PptxGenJS does not export `ShapeType` as a module binding (it lives on the
 * instance), so we use the literal shape names it accepts — same values the
 * library would provide.
 */
const ShapeType = Object.freeze({
  roundRect: 'roundRect',
  rect: 'rect',
  ellipse: 'ellipse',
  line: 'line',
});

/** A soft card/panel derived from the theme (no hard-coded colours). */
export function addPanel(slide, { box, theme, fill, radius = theme.cornerRadius, line = false, transparency = 0 }) {
  slide.addShape(ShapeType.roundRect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    rectRadius: radius,
    fill: { color: stripHash(fill || mix(theme.background, theme.primary, 0.06)), transparency },
    line: line
      ? { color: stripHash(mix(theme.background, theme.primary, 0.22)), width: 0.75 }
      : { color: 'FFFFFF', width: 0, transparency: 100 },
  });
}

/** Solid brand block (section rails, header strips). */
export function addBlock(slide, { box, theme, color, radius = 0 }) {
  slide.addShape(radius > 0 ? ShapeType.roundRect : ShapeType.rect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    ...(radius > 0 ? { rectRadius: radius } : {}),
    fill: { color: stripHash(color || theme.primary) },
    line: { color: 'FFFFFF', width: 0, transparency: 100 },
  });
}

/** Short accent rule under a title. */
export function addAccentBar(slide, { box, theme, color }) {
  slide.addShape(ShapeType.rect, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: stripHash(color || theme.accent) },
    line: { color: 'FFFFFF', width: 0, transparency: 100 },
  });
}

/** Circular marker (timeline nodes, step badges). */
export function addDot(slide, { box, theme, color, filled = true }) {
  slide.addShape(ShapeType.ellipse, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: filled ? { color: stripHash(color || theme.accent) } : { color: stripHash(theme.background) },
    line: { color: stripHash(color || theme.accent), width: 1.5 },
  });
}

/** Numbered badge used by process steps and agendas. */
export function addBadge(slide, { box, theme, label, color }) {
  slide.addShape(ShapeType.ellipse, {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: { color: stripHash(color || theme.primary) },
    line: { color: 'FFFFFF', width: 0, transparency: 100 },
  });
  slide.addText(String(label), {
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fontSize: 11,
    fontFace: theme.fontBody,
    bold: true,
    color: stripHash(theme.background),
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
}

export default { addPanel, addBlock, addAccentBar, addDot, addBadge };
