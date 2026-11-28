/**
 * Layout engine — deterministic geometry for the 16:9 canvas.
 *
 * Every box on every slide comes from one of the primitives below. They do
 * no I/O, no AI and no randomness: given the same inputs they always return
 * the same coordinates, which is what makes the generated PPTX reproducible
 * and testable.
 *
 * The canvas is PowerPoint's 16:9 size (10in × 5.625in). All primitives
 * keep content inside `SAFE` margins and above the source-reference footer
 * band, and every primitive clamps its own height so boxes can never
 * overlap the footer or the slide edge.
 *
 * Primitives (one per layout family used by the 15 plan slide types):
 *   fullTitle · titleAndBody · twoColumn · threeColumn · metricCards ·
 *   comparison · chartWithInsight · tableRegion · timeline · process ·
 *   quote · imageWithText · sectionDivider · conclusion
 * (`agenda`, `executive-summary`, `text`, `appendix` share titleAndBody.)
 */
import { charsPerLine, wrapText, clamp } from './pptxHelpers.js';

/** PowerPoint 16:9 slide size in inches. */
export const SLIDE = Object.freeze({ width: 10, height: 5.625 });

/** Safe margins — nothing but deliberate full-bleed panels leaves this. */
export const SAFE = Object.freeze({ left: 0.5, right: 0.5, top: 0.4, bottom: 0.4 });

/** Source-reference footer band. */
export const FOOTER = Object.freeze({ height: 0.24, gap: 0.1, fontSize: 7.5 });

/** Standard type sizes (points) — geometry only, colours come from theme. */
export const TYPE = Object.freeze({
  heroTitle: 40,
  title: 26,
  subtitle: 13,
  kicker: 10,
  body: 14,
  small: 11,
  metric: 30,
  quote: 20,
});

const CONTENT_X = SAFE.left;
const CONTENT_W = SLIDE.width - SAFE.left - SAFE.right;

/** Bottom edge available to a slide body (footer band excluded). */
function bodyBottom(hasFooter) {
  return SLIDE.height - SAFE.bottom - (hasFooter ? FOOTER.height + FOOTER.gap : 0);
}

/** The bottom band reserved for the source footer. */
export function footerBox(hasFooter) {
  if (!hasFooter) return null;
  return {
    x: CONTENT_X,
    y: SLIDE.height - SAFE.bottom - FOOTER.height + 0.04,
    w: CONTENT_W,
    h: FOOTER.height,
  };
}

/**
 * The standard header band: optional kicker, title, optional subtitle and
 * an accent rule, stacked from the top safe margin.
 *
 * @returns {{ kickerBox, titleBox, subtitleBox, ruleBox, body }}
 *   `body` is the remaining area for slide content.
 */
export function titleBand({ theme, title = '', subtitle = '', kicker = '', hasFooter = true }) {
  const x = CONTENT_X;
  const w = CONTENT_W;
  let y = SAFE.top;

  let kickerBox = null;
  if (kicker) {
    kickerBox = { x, y, w, h: 0.22 };
    y += 0.26;
  }

  const titleLines = Math.min(
    2,
    wrapText(title, charsPerLine(w * 0.94, TYPE.title, theme.fontHeading)).length,
  );
  const titleH = Math.max(0.5, titleLines * 0.42 + 0.1);
  const titleBox = { x, y, w: w * 0.94, h: titleH };
  y += titleH;

  let subtitleBox = null;
  if (subtitle) {
    subtitleBox = { x, y, w: w * 0.82, h: 0.3 };
    y += 0.34;
  }

  const ruleBox = { x, y: y + 0.02, w: 1.4, h: 0.045 };
  y += 0.16;

  const bottom = bodyBottom(hasFooter);
  const body = { x, y: y + 0.1, w, h: Math.max(0.5, bottom - (y + 0.1)) };

  return { kickerBox, titleBox, subtitleBox, ruleBox, body, bottom };
}

/** Opening slide: big centred title block with an accent bar. */
export function fullTitle({ theme, hasSubtitle = true, hasFooter = false }) {
  const x = CONTENT_X;
  const w = CONTENT_W;
  const bottom = bodyBottom(hasFooter);
  const blockHeight = (hasSubtitle ? 2.1 : 1.5);
  const top = Math.max(SAFE.top + 0.4, (bottom - blockHeight) / 2 - 0.2);

  return {
    accentBar: { x, y: top - 0.28, w: 1.8, h: 0.06 },
    titleBox: { x, y: top, w: w * 0.9, h: 1.15 },
    subtitleBox: hasSubtitle ? { x, y: top + 1.2, w: w * 0.78, h: 0.7 } : null,
    metaBox: { x, y: bottom - 0.5, w: w * 0.7, h: 0.4 },
    body: { x, y: top, w, h: Math.max(0.6, bottom - top) },
    bottom,
  };
}

/** Title + one body region (bullets, paragraph or list). */
export function titleAndBody({ theme, title, subtitle = '', kicker = '', hasFooter = true }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  return { ...band, footer: footerBox(hasFooter) };
}

/** Two equal columns with a gutter. */
export function twoColumn({ theme, title, subtitle = '', kicker = '', hasFooter = true, gutter = 0.4 }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const columnWidth = (band.body.w - gutter) / 2;
  return {
    ...band,
    left: { x: band.body.x, y: band.body.y, w: columnWidth, h: band.body.h },
    right: { x: band.body.x + columnWidth + gutter, y: band.body.y, w: columnWidth, h: band.body.h },
    divider: { x: band.body.x + columnWidth + gutter / 2 - 0.01, y: band.body.y + 0.1, w: 0.02, h: band.body.h - 0.2 },
    footer: footerBox(hasFooter),
  };
}

/** `count` equal columns (2 or 3) with a shared gutter. */
export function threeColumn({ theme, title, subtitle = '', kicker = '', hasFooter = true, count = 3, gutter = 0.3 }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const columns = clamp(count, 1, 3);
  const columnWidth = (band.body.w - gutter * (columns - 1)) / columns;
  const boxes = [];
  for (let index = 0; index < columns; index += 1) {
    boxes.push({
      x: band.body.x + index * (columnWidth + gutter),
      y: band.body.y,
      w: columnWidth,
      h: band.body.h,
    });
  }
  return { ...band, columns: boxes, footer: footerBox(hasFooter) };
}

/**
 * A grid of metric cards: `count` cards (1–6) laid out in rows of 2 or 3.
 * Each card exposes `valueBox` (large figure) and `labelBox` (caption).
 */
export function metricCards({ theme, title, subtitle = '', kicker = '', hasFooter = true, count = 3 }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const total = clamp(count, 1, 6);
  const columns = total <= 2 ? total : total <= 4 ? 2 : 3;
  const rows = Math.ceil(total / columns);
  const gapX = 0.26;
  const gapY = 0.24;
  const cardWidth = (band.body.w - gapX * (columns - 1)) / columns;
  const cardHeight = (band.body.h - gapY * (rows - 1)) / rows;

  const cards = [];
  for (let index = 0; index < total; index += 1) {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const x = band.body.x + column * (cardWidth + gapX);
    const y = band.body.y + row * (cardHeight + gapY);
    cards.push({
      x,
      y,
      w: cardWidth,
      h: cardHeight,
      valueBox: { x: x + 0.14, y: y + cardHeight * 0.18, w: cardWidth - 0.28, h: cardHeight * 0.42 },
      labelBox: { x: x + 0.14, y: y + cardHeight * 0.6, w: cardWidth - 0.28, h: cardHeight * 0.34 },
    });
  }
  return { ...band, cards, footer: footerBox(hasFooter) };
}

/** Side-by-side comparison with a centre divider. */
export function comparison({ theme, title, subtitle = '', kicker = '', hasFooter = true }) {
  return twoColumn({ theme, title, subtitle, kicker, hasFooter, gutter: 0.5 });
}

/** Chart on the left (~64%), insight panel on the right. */
export function chartWithInsight({ theme, title, subtitle = '', kicker = '', hasFooter = true, insights = 3 }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const gap = 0.34;
  const chartWidth = (band.body.w - gap) * 0.64;
  return {
    ...band,
    chart: { x: band.body.x, y: band.body.y, w: chartWidth, h: band.body.h },
    insight: {
      x: band.body.x + chartWidth + gap,
      y: band.body.y,
      w: band.body.w - chartWidth - gap,
      h: band.body.h,
    },
    insightCount: clamp(insights, 1, 4),
    footer: footerBox(hasFooter),
  };
}

/** Full-width table area. */
export function tableRegion({ theme, title, subtitle = '', kicker = '', hasFooter = true }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  return { ...band, table: { ...band.body }, footer: footerBox(hasFooter) };
}

/**
 * Vertical timeline: a left rail with one node per step (max 6), each node
 * a marker plus a text box — vertical so long point text stays readable.
 */
export function timeline({ theme, title, subtitle = '', kicker = '', hasFooter = true, count = 4 }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const total = clamp(count, 1, 6);
  const railX = band.body.x + 0.16;
  const nodeHeight = band.body.h / total;
  const nodes = [];
  for (let index = 0; index < total; index += 1) {
    const y = band.body.y + index * nodeHeight;
    nodes.push({
      marker: { x: railX - 0.09, y: y + nodeHeight / 2 - 0.09, w: 0.18, h: 0.18 },
      text: { x: railX + 0.3, y: y + 0.04, w: band.body.w - 0.5, h: Math.max(0.3, nodeHeight - 0.08) },
    });
  }
  return {
    ...band,
    rail: { x: railX, y: band.body.y + 0.1, w: 0.03, h: band.body.h - 0.2 },
    nodes,
    footer: footerBox(hasFooter),
  };
}

/**
 * Process steps: chevron-style boxes in a single row (≤4 steps) or a
 * 2-row grid, each with a numbered badge and a text box underneath.
 */
export function process({ theme, title, subtitle = '', kicker = '', hasFooter = true, count = 3 }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const total = clamp(count, 1, 8);
  const columns = total <= 4 ? total : Math.ceil(total / 2);
  const rows = Math.ceil(total / columns);
  const gapX = 0.2;
  const gapY = 0.24;
  const stepWidth = (band.body.w - gapX * (columns - 1)) / columns;
  const stepHeight = (band.body.h - gapY * (rows - 1)) / rows;

  const steps = [];
  for (let index = 0; index < total; index += 1) {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const x = band.body.x + column * (stepWidth + gapX);
    const y = band.body.y + row * (stepHeight + gapY);
    steps.push({
      box: { x, y, w: stepWidth, h: Math.min(0.44, stepHeight * 0.4) },
      badge: { x: x + 0.1, y: y + 0.07, w: 0.3, h: 0.3 },
      text: { x: x + 0.02, y: y + stepHeight * 0.44, w: stepWidth - 0.04, h: Math.max(0.3, stepHeight * 0.54) },
    });
  }
  return { ...band, steps, footer: footerBox(hasFooter) };
}

/** Pull quote: oversized mark, quote block, optional attribution. */
export function quote({ theme, title = '', subtitle = '', hasFooter = true }) {
  const band = titleBand({ theme, title, subtitle, kicker: '', hasFooter });
  const bottom = band.bottom ?? bodyBottom(hasFooter);
  const quoteHeight = Math.max(1.2, bottom - band.body.y - 0.5);
  return {
    ...band,
    markBox: { x: band.body.x, y: band.body.y - 0.1, w: 0.9, h: 0.9 },
    quoteBox: { x: band.body.x + 0.2, y: band.body.y + 0.5, w: band.body.w - 0.6, h: quoteHeight - 0.5 },
    attributionBox: { x: band.body.x + 0.2, y: bottom - 0.34, w: band.body.w - 0.6, h: 0.32 },
    footer: footerBox(hasFooter),
  };
}

/** Image on one side, text on the other (text goes full width without an image). */
export function imageWithText({ theme, title, subtitle = '', kicker = '', hasFooter = true, hasImage = true }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const gap = 0.4;
  if (!hasImage) {
    return { ...band, image: null, text: { ...band.body }, footer: footerBox(hasFooter) };
  }
  const imageWidth = (band.body.w - gap) * 0.46;
  return {
    ...band,
    image: { x: band.body.x, y: band.body.y, w: imageWidth, h: band.body.h },
    text: {
      x: band.body.x + imageWidth + gap,
      y: band.body.y,
      w: band.body.w - imageWidth - gap,
      h: band.body.h,
    },
    footer: footerBox(hasFooter),
  };
}

/** Section divider: accent rail, section index, big title. */
export function sectionDivider({ theme, hasFooter = false }) {
  const bottom = bodyBottom(hasFooter);
  const blockTop = Math.max(SAFE.top + 0.6, (bottom - 1.6) / 2);
  return {
    rail: { x: 0, y: 0, w: 0.34, h: SLIDE.height },
    indexBox: { x: 0.75, y: blockTop - 0.5, w: 3, h: 0.34 },
    titleBox: { x: 0.75, y: blockTop, w: SLIDE.width - 1.5, h: 0.95 },
    subtitleBox: { x: 0.75, y: blockTop + 1.0, w: SLIDE.width - 2.4, h: 0.6 },
    body: { x: 0.75, y: blockTop, w: SLIDE.width - 1.5, h: 1.6 },
    bottom,
    footer: footerBox(hasFooter),
  };
}

/** Closing slide: title, takeaways and a call-to-action strip. */
export function conclusion({ theme, title, subtitle = '', kicker = '', hasFooter = true }) {
  const band = titleBand({ theme, title, subtitle, kicker, hasFooter });
  const ctaHeight = 0.5;
  const bodyHeight = Math.max(0.5, band.body.h - ctaHeight - 0.18);
  return {
    ...band,
    body: { x: band.body.x, y: band.body.y, w: band.body.w, h: bodyHeight },
    cta: {
      x: band.body.x,
      y: band.body.y + bodyHeight + 0.18,
      w: band.body.w,
      h: ctaHeight,
    },
    footer: footerBox(hasFooter),
  };
}

export default {
  SLIDE,
  SAFE,
  FOOTER,
  TYPE,
  footerBox,
  titleBand,
  fullTitle,
  titleAndBody,
  twoColumn,
  threeColumn,
  metricCards,
  comparison,
  chartWithInsight,
  tableRegion,
  timeline,
  process,
  quote,
  imageWithText,
  sectionDivider,
  conclusion,
};
