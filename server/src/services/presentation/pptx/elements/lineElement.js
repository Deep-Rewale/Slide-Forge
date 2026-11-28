/**
 * Line elements — rules, dividers, connectors and timeline rails.
 *
 * Thin structural lines: the accent rule under titles, the vertical gutter
 * between columns, timeline rails and process arrows. Colours always come
 * from the theme.
 */
import { stripHash, mix } from '../pptxHelpers.js';

/** Horizontal rule (title underline, section separator). */
export function addRule(slide, { x, y, w, theme, color, thickness = 0.04 }) {
  slide.addShape('rect', {
    x,
    y,
    w,
    h: thickness,
    fill: { color: stripHash(color || theme.accent) },
    line: { color: 'FFFFFF', width: 0, transparency: 100 },
  });
}

/** Vertical divider between two columns. */
export function addVerticalDivider(slide, { box, theme, color }) {
  slide.addShape('rect', {
    x: box.x,
    y: box.y,
    w: Math.max(0.015, box.w),
    h: box.h,
    fill: { color: stripHash(color || mix(theme.background, theme.primary, 0.18)) },
    line: { color: 'FFFFFF', width: 0, transparency: 100 },
  });
}

/** Timeline rail: a thin vertical spine behind the node markers. */
export function addRail(slide, { box, theme, color }) {
  slide.addShape('rect', {
    x: box.x,
    y: box.y,
    w: Math.max(0.02, box.w),
    h: box.h,
    fill: { color: stripHash(color || mix(theme.background, theme.primary, 0.25)) },
    line: { color: 'FFFFFF', width: 0, transparency: 100 },
  });
}

/** Arrow connector used between process steps. */
export function addArrow(slide, { x, y, w, theme, color }) {
  slide.addShape('line', {
    x,
    y,
    w,
    h: 0,
    line: {
      color: stripHash(color || theme.secondary),
      width: 1.5,
      endArrowType: 'triangle',
    },
  });
}

export default { addRule, addVerticalDivider, addRail, addArrow };
