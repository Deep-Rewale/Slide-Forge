/**
 * PPTX renderer — the deterministic core of Phase 4.
 *
 *   renderPresentation({ presentationPlan, sourceDocuments, theme })
 *
 * Contract:
 *   - consumes ONLY the validated PresentationPlan (the Phase 3 artifact)
 *     plus pre-extracted source documents; it never calls an AI provider,
 *     never re-parses raw files and never reads the network;
 *   - returns a PPTX node buffer, structured warnings and render metadata;
 *   - throws `INVALID_PLAN` for a plan that fails schema validation — a
 *     malformed plan can never reach storage;
 *   - every colour, font, radius and spacing value comes from the theme;
 *   - every coordinate comes from the layout engine (no AI coordinates).
 *
 * The 15 PLAN_SLIDE_TYPES each map to one layout primitive with a stable
 * contract, and unsupported types degrade to a text slide + warning.
 */
import PptxGenJS from 'pptxgenjs';
import { z } from 'zod';
import { presentationPlanSchema } from '../../ai/schemas/presentationPlanSchema.js';
import {
  GENERATION_LIMITS,
  PLAN_SLIDE_TYPES,
  PLANNING_LIMITS,
  RENDERER_VERSION,
} from '../../../config/constants.js';
import env from '../../../config/env.js';
import { resolveTheme } from './pptxTheme.js';
import * as layout from './pptxLayoutEngine.js';
import * as helpers from './pptxHelpers.js';
import { addText, addBullets, addKicker } from './elements/textElement.js';
import { addPanel, addBlock, addAccentBar, addDot, addBadge } from './elements/shapeElement.js';
import { addRule, addVerticalDivider, addRail, addArrow } from './elements/lineElement.js';
import { addChartElement, SUPPORTED_CHART_TYPES } from './elements/chartElement.js';
import { addTableElement } from './elements/tableElement.js';
import { addImageElement } from './elements/imageElement.js';
import { deriveChartData, deriveTableData, imageCandidatesFor } from './pptxData.js';
import { chartDataSchema, normalizeLegacyPlacement, tableDataSchema, textPlacementSchema } from '../../../validators/planEditingSchemas.js';
import { bodyTextBoxes, chartForType, effectiveChartType, textPlacement } from '../planEditing.js';
import { slideDesignSchema, validateDesignIdentities, validateSlideDesign } from '../design/designPins.js';
import { resolveDesignSlide } from '../design/resolveSlide.js';
import { repairPackageObjectIds } from './pptxObjectIds.js';
import { addResolvedSlide, loadDesignPicture } from './resolvedSlidePptx.js';
import { pictureKey, pinnedPictures } from '../design/ownedPictures.js';

const { TYPE, FOOTER } = layout;

// Stored plans already have verified citations. Validate the extra fields
// the renderer reads without changing the Phase 3 AI response schema.
const planSlide = presentationPlanSchema.shape.slides.element;
const renderSlide = planSlide.extend({
  type: z.string().min(1).max(80),
  sourceReferences: z.array(planSlide.shape.sourceReferences.unwrap().element.extend({
    fileName: z.string().max(300).optional(),
    label: z.string().max(300).optional(),
    format: z.string().max(20).optional(),
    sheet: z.string().max(100).optional(),
  })).max(30).default([]),
  chartRecommendation: z.union([
    planSlide.shape.chartRecommendation,
    z.object({ chartType: z.enum(SUPPORTED_CHART_TYPES), description: z.string().min(1).max(500) }),
  ]).default(null),
  chartData: chartDataSchema.optional(),
  tableData: tableDataSchema.optional(),
  textPlacement: textPlacementSchema.optional(),
  design: slideDesignSchema.optional(),
}).overwrite(normalizeLegacyPlacement);
export const renderPlanSchema = presentationPlanSchema.extend({
  slides: z.array(renderSlide).min(1).max(PLANNING_LIMITS.maxSlides * 2),
}).superRefine((plan, ctx) => {
  validateDesignIdentities(plan, ctx);
  plan.slides.forEach((slide, index) => validateSlideDesign(slide, {
    addIssue: (issue) => ctx.addIssue({ ...issue, path: ['slides', index, ...issue.path] }),
  }));
});

/** Fonts that exist on Windows, macOS, Google Slides and LibreOffice. */
const SAFE_FONTS = new Set([
  'Calibri',
  'Arial',
  'Georgia',
  'Trebuchet MS',
  'Verdana',
  'Tahoma',
  'Times New Roman',
  'Courier New',
  'Helvetica',
  'Carlito',
]);

/** Thrown when the plan cannot be rendered (structural failure). */
export class RenderError extends Error {
  constructor(message, code = 'INVALID_PLAN') {
    super(message);
    this.name = 'RenderError';
    this.code = code;
  }
}

/** Effective generation limits: constants ← env ← per-call override. */
function resolveLimits(overrides = {}) {
  return {
    ...GENERATION_LIMITS,
    ...env.generation,
    ...overrides,
  };
}

/**
 * Substitute a font that is unlikely to exist so a deck never renders with
 * an unexpected fallback face. Reports FONT_FALLBACK once per deck.
 */
function applyFontFallback(theme, warn) {
  const fallback = (face) => (SAFE_FONTS.has(face) ? face : 'Arial');
  const fontHeading = fallback(theme.fontHeading);
  const fontBody = fallback(theme.fontBody);
  if (fontHeading !== theme.fontHeading || fontBody !== theme.fontBody) {
    warn(
      'FONT_FALLBACK',
      `Theme font "${fontHeading !== theme.fontHeading ? theme.fontHeading : theme.fontBody}" is not universally available; Arial was substituted.`,
    );
  }
  return { ...theme, fontHeading, fontBody };
}

/** Split a key point into `label: value` for metric cards. */
function parseMetric(point) {
  const text = helpers.normalizeText(point);
  if (!text) return { value: '', label: '' };
  const split = text.match(/^(.{2,70}?)[::]\s*(\S.*)$/);
  if (split && /\d/.test(split[2])) {
    return { value: helpers.truncate(split[2], 18), label: helpers.truncate(split[1], 70) };
  }
  const found = text.match(/[-+]?\d[\d,\s]*(?:\.\d+)?\s*(?:%|[A-Za-z]{0,3})?/);
  if (found) {
    const value = helpers.truncate(found[0].trim(), 18);
    const label = helpers.truncate(text.replace(found[0], '').trim().replace(/[:\-–,]$/, ''), 70);
    return { value, label: label || text };
  }
  return { value: '', label: helpers.truncate(text, 90) };
}

/** Bullets + optional trailing paragraph, fitted into one body box. */
function addBody(ctx, box, { fontSize = TYPE.body, ordered = false, paragraph = true } = {}) {
  const { entry, theme, limits, warn } = ctx;
  const points = (entry.keyPoints || []).filter(Boolean);
  const body = helpers.normalizeText(entry.bodyContent);

  const hasParagraph = paragraph && body.length > 0;
  const boxes = bodyTextBoxes(box, hasParagraph, points.length > 0);

  if (points.length > 0) {
    const result = addBullets(ctx.slide, {
      points,
      box: boxes.points,
      theme,
      fontSize,
      ordered,
      maxItems: limits.maxBulletsPerSlide,
    });
    if (result.dropped > 0) {
      warn(
        'CONTENT_REDUCED',
        `${result.dropped} of ${points.length} points did not fit on the slide and were omitted.`,
      );
    }
    if (result.overflow) warn('TEXT_OVERFLOW', 'Some bullet text could not fit and was shortened.');
  } else if (hasParagraph) {
    const result = addText(ctx.slide, {
      text: body,
      ...textPlacement(entry, 'bodyContent', boxes.paragraph),
      theme,
      fontSize,
      fontFace: theme.fontBody,
      color: theme.text,
    });
    if (result.overflow) warn('TEXT_OVERFLOW', 'Paragraph text could not fit and was shortened.');
    return;
  }

  if (hasParagraph) {
    const result = addText(ctx.slide, {
      text: body,
      ...textPlacement(entry, 'bodyContent', boxes.paragraph),
      theme,
      fontSize: Math.max(10, fontSize - 2),
      fontFace: theme.fontBody,
      color: theme.mutedText,
    });
    if (result.overflow) warn('TEXT_OVERFLOW', 'Body text could not fit and was shortened.');
  }
}

// --- Slide type handlers ----------------------------------------------------

function placeHeader({ slide, entry, theme, warn }, geo, kicker = '') {
  const title = addText(slide, {
    text: entry.title,
    ...textPlacement(entry, 'title', geo.titleBox),
    theme,
    fontSize: TYPE.title,
    fontFace: theme.fontHeading,
    color: theme.primary,
    bold: true,
    maxLines: 2,
  });
  if (title.truncated) warn('TEXT_OVERFLOW', 'The slide title was shortened to fit.');
  if (geo.kickerBox) addKicker(slide, { text: kicker, box: geo.kickerBox, theme });
  if (geo.subtitleBox) {
    const subtitle = addText(slide, {
      text: entry.subtitle,
      ...textPlacement(entry, 'subtitle', geo.subtitleBox),
      theme,
      fontSize: TYPE.subtitle,
      color: theme.mutedText,
      maxLines: 1,
    });
    if (subtitle.truncated) warn('TEXT_OVERFLOW', 'The slide subtitle was shortened to fit.');
  }
  addAccentBar(slide, { box: geo.ruleBox, theme });
}

function renderTitle(ctx) {
  const { slide, entry, plan, theme, warn } = ctx;
  const subtitle = helpers.normalizeText(entry.subtitle || plan.subtitle);
  const geo = layout.fullTitle({ theme, hasSubtitle: Boolean(subtitle), hasFooter: entry.sourceReferences.length > 0 });

  addAccentBar(slide, { box: geo.accentBar, theme });
  const title = addText(slide, {
    text: entry.title,
    ...textPlacement(entry, 'title', geo.titleBox),
    theme,
    fontSize: TYPE.heroTitle,
    fontFace: theme.fontHeading,
    color: theme.primary,
    maxLines: 2,
    minFontSize: 24,
  });
  if (title.truncated) warn('TEXT_OVERFLOW', 'The opening title was shortened to fit.');
  if (subtitle) {
    addText(slide, {
      text: subtitle,
      ...textPlacement(entry, 'subtitle', geo.subtitleBox),
      theme,
      fontSize: TYPE.subtitle,
      fontFace: theme.fontBody,
      color: theme.mutedText,
      maxLines: 2,
    });
  }
  const meta = [plan.objective, plan.audience ? `For ${plan.audience}` : '']
    .filter(Boolean)
    .join('  ·  ');
  if (meta) {
    addText(slide, {
      text: meta,
      box: geo.metaBox,
      theme,
      fontSize: TYPE.small,
      fontFace: theme.fontBody,
      color: theme.mutedText,
      maxLines: 2,
    });
  }
}

function renderAgenda(ctx) {
  const { slide, plan, theme } = ctx;
  const derived = plan.slides
    .filter((item) => item.type === 'section' || item.type === 'executive-summary')
    .map((item) => item.title);
  const points = ctx.entry.keyPoints.length ? ctx.entry.keyPoints : derived;
  const geo = layout.titleAndBody({
    theme,
    title: ctx.entry.title,
    subtitle: helpers.normalizeText(ctx.entry.subtitle),
  });
  placeHeader(ctx, geo);

  addBody({ ...ctx, entry: { ...ctx.entry, keyPoints: points, bodyContent: '' } }, geo.body, {
    ordered: true,
    paragraph: false,
  });
  if (!points.length) {
    addKicker(slide, {
      text: 'Agenda',
      box: { x: geo.body.x, y: geo.body.y, w: 3, h: 0.22 },
      theme,
    });
  }
}

function renderSection(ctx) {
  const { slide, entry, plan, theme } = ctx;
  const geo = layout.sectionDivider({ theme, hasFooter: true });
  const sectionNumber =
    plan.slides.filter((item, index) => index < ctx.index && item.type === 'section').length + 1;

  addBlock(slide, { box: geo.rail, theme, color: theme.primary });
  addText(slide, {
    text: `SECTION ${sectionNumber}`,
    box: geo.indexBox,
    theme,
    fontSize: TYPE.kicker,
    fontFace: theme.fontBody,
    color: theme.accent,
    bold: true,
    maxLines: 1,
  });
  addText(slide, {
    text: entry.title,
    ...textPlacement(entry, 'title', geo.titleBox),
    theme,
    fontSize: 34,
    fontFace: theme.fontHeading,
    color: theme.primary,
    maxLines: 2,
    minFontSize: 24,
  });
  const subtitle = helpers.normalizeText(entry.subtitle);
  if (subtitle) {
    addText(slide, {
      text: subtitle,
      ...textPlacement(entry, 'subtitle', geo.subtitleBox),
      theme,
      fontSize: TYPE.subtitle,
      fontFace: theme.fontBody,
      color: theme.mutedText,
      maxLines: 2,
    });
  }
}

function renderTextSlide(ctx) {
  const { entry, theme } = ctx;
  const geo = layout.titleAndBody({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    kicker: entry.type === 'appendix' ? 'Appendix' : '',
  });
  placeHeader(ctx, geo, 'Appendix');
  addBody(ctx, geo.body, { fontSize: entry.type === 'appendix' ? 13 : TYPE.body });
}

function renderExecutiveSummary(ctx) {
  const { entry, theme } = ctx;
  const geo = layout.titleAndBody({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    kicker: 'Executive summary',
  });
  placeHeader(ctx, geo, 'Executive summary');
  addBody(ctx, geo.body, { fontSize: TYPE.body + 1 });
}

function renderComparison(ctx) {
  const { slide, entry, theme } = ctx;
  const points = (entry.keyPoints || []).filter(Boolean);
  const geo = layout.comparison({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
  });

  placeHeader(ctx, geo);
  addVerticalDivider(slide, { box: geo.divider, theme });

  const splitAt = Math.ceil(points.length / 2);
  const left = points.slice(0, splitAt);
  const right = points.slice(splitAt);

  if (left.length) {
    addBody({ ...ctx, entry: { ...entry, keyPoints: left, bodyContent: '' } }, geo.left, {
      paragraph: false,
    });
  }
  if (right.length) {
    addBody({ ...ctx, entry: { ...entry, keyPoints: right, bodyContent: '' } }, geo.right, {
      paragraph: false,
    });
  }
  if (!points.length) addBody(ctx, geo.left, { paragraph: true });
}

function renderMetric(ctx) {
  const { slide, entry, theme, warn } = ctx;
  const points = (entry.keyPoints || []).filter(Boolean).slice(0, 6);
  if (entry.keyPoints.length > points.length) {
    warn('CONTENT_REDUCED', `The metric slide shows ${points.length} of ${entry.keyPoints.length} metrics.`);
  }
  const geo = layout.metricCards({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    count: Math.max(1, points.length),
  });
  placeHeader(ctx, geo);

  if (!points.length) {
    addBody(ctx, geo.body, { paragraph: true });
    return;
  }

  geo.cards.forEach((card, index) => {
    const metric = parseMetric(points[index] || '');
    addPanel(slide, { box: card, theme, fill: helpers.mix(theme.background, theme.primary, 0.06) });
    addAccentBar(slide, {
      box: { x: card.x + 0.14, y: card.y + 0.1, w: 0.5, h: 0.045 },
      theme,
      color: theme.accent,
    });
    const valueBox = metric.value
      ? card.valueBox
      : { x: card.valueBox.x, y: card.y + card.h * 0.3, w: card.valueBox.w, h: card.h * 0.5 };
    const valueResult = addText(slide, {
      text: metric.value || metric.label,
      box: valueBox,
      theme,
      fontSize: metric.value ? TYPE.metric : TYPE.small + 2,
      fontFace: theme.fontHeading,
      color: theme.primary,
      bold: true,
      align: 'center',
      valign: 'middle',
      maxLines: 2,
      minFontSize: 10,
    });
    if (valueResult.overflow) warn('TEXT_OVERFLOW', 'A metric value could not fit and was shortened.');
    if (metric.value && metric.label) {
      addText(slide, {
        text: metric.label,
        box: card.labelBox,
        theme,
        fontSize: TYPE.small,
        fontFace: theme.fontBody,
        color: theme.mutedText,
        align: 'center',
        valign: 'top',
        maxLines: 2,
        minFontSize: 8,
      });
    }
  });
}

function renderChart(ctx) {
  const { slide, entry, theme, documents, warn, meta, slideNumber } = ctx;
  const chartType = effectiveChartType(entry);
  const data = entry.chartData ? chartForType(entry.chartData, chartType) : deriveChartData({
    slide: entry,
    sourceDocuments: documents,
    fallbackChartType: chartType,
  });

  const insights = (entry.keyPoints || []).filter(Boolean);
  const geo = layout.chartWithInsight({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    insights: insights.length,
  });
  placeHeader(ctx, geo);

  if (!data) {
    warn(
      'MISSING_CHART_DATA',
      'No numeric data was found in the source documents for this chart; the slide was rendered as an insight slide instead.',
    );
    addPanel(slide, { box: geo.chart, theme, fill: helpers.mix(theme.background, theme.primary, 0.06) });
    const note = entry.chartRecommendation?.description || entry.visualRecommendation || '';
    if (note) {
      addText(slide, {
        text: helpers.normalizeText(note),
        box: { x: geo.chart.x + 0.2, y: geo.chart.y + 0.2, w: geo.chart.w - 0.4, h: geo.chart.h - 0.4 },
        theme,
        fontSize: TYPE.small + 1,
        fontFace: theme.fontBody,
        color: theme.mutedText,
        valign: 'middle',
      });
    }
  } else {
    const placed = addChartElement(slide, {
      chartType,
      categories: data.categories,
      series: data.series,
      xValues: data.xValues,
      box: geo.chart,
      theme,
      title: entry.chartData?.title || '',
    });
    if (!placed.placed) {
      warn('MISSING_CHART_DATA', 'The chart could not be drawn from the available source data.');
    } else {
      meta.charts.push({
        slideNumber,
        chartType,
        title: entry.chartData?.title || data.title || entry.title,
        categories: data.categories,
        series: data.series.map((series) => ({ name: series.name, values: series.values })),
        xValues: data.xValues,
        source: data.source,
        sourceReferences: entry.sourceReferences,
        ...(entry.chartData && { manuallyEdited: true }),
      });
    }
  }

  addPanel(slide, { box: geo.insight, theme, fill: helpers.mix(theme.background, theme.primary, 0.05) });
  const insightBox = {
    x: geo.insight.x + 0.16,
    y: geo.insight.y + 0.16,
    w: geo.insight.w - 0.32,
    h: geo.insight.h - 0.32,
  };
  if (insights.length) {
    const result = addBullets(slide, {
      points: insights.slice(0, geo.insightCount),
      box: insightBox,
      theme,
      fontSize: TYPE.small + 1,
      maxItems: geo.insightCount,
    });
    const omitted = insights.length - result.placed;
    if (omitted > 0) {
      warn('CONTENT_REDUCED', `${omitted} insight(s) did not fit beside the chart.`);
    }
  } else if (entry.subtitle) {
    addText(slide, {
      text: helpers.normalizeText(entry.subtitle),
      box: insightBox,
      theme,
      fontSize: TYPE.small + 1,
      color: theme.mutedText,
      valign: 'middle',
    });
  }
}

function renderTable(ctx) {
  const { slide, entry, theme, documents, warn, limits, meta, slideNumber } = ctx;
  const data = entry.tableData ?? deriveTableData({ slide: entry, sourceDocuments: documents });
  const geo = layout.tableRegion({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
  });

  placeHeader(ctx, geo);
  if (!data) {
    warn(
      'UNSUPPORTED_CONTENT',
      'No table data was found in the source documents; the slide was rendered as text instead.',
    );
    addBody(ctx, geo.table, { paragraph: true });
    return;
  }

  const result = addTableElement(slide, {
    header: data.header,
    rows: data.rows,
    box: geo.table,
    theme,
    maxRows: limits.maxTableRowsPerSlide,
    maxColumns: limits.maxTableColumnsPerSlide,
    sourceNote: data.source?.fileName,
    warn,
  });

  meta.tables.push({
    slideNumber,
    rowCount: result.rowCount,
    columnCount: result.columnCount,
    truncated: result.truncated,
    split: result.split,
    source: data.source,
    ...(entry.tableData && { manuallyEdited: true }),
  });
}

function renderTimeline(ctx) {
  const { slide, entry, theme, warn } = ctx;
  const all = (entry.keyPoints || []).filter(Boolean);
  const points = all.slice(0, 6);
  if (all.length > points.length) {
    warn('CONTENT_REDUCED', `Timeline shows ${points.length} of ${all.length} steps.`);
  }

  const geo = layout.timeline({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    count: points.length || 1,
  });

  placeHeader(ctx, geo);
  addRail(slide, { box: geo.rail, theme });
  if (!points.length) {
    addBody(ctx, geo.body, { paragraph: true });
    return;
  }

  points.forEach((point, index) => {
    const node = geo.nodes[index];
    addDot(slide, { box: node.marker, theme, color: theme.accent });
    const result = addText(slide, {
      text: point,
      box: node.text,
      theme,
      fontSize: TYPE.small + 2,
      fontFace: theme.fontBody,
      color: theme.text,
      valign: 'middle',
      maxLines: 2,
      minFontSize: 9,
    });
    if (result.overflow) warn('TEXT_OVERFLOW', 'A timeline entry could not fit and was shortened.');
  });
}

function renderProcess(ctx) {
  const { slide, entry, theme, warn } = ctx;
  const all = (entry.keyPoints || []).filter(Boolean);
  const steps = all.slice(0, 8);
  if (all.length > steps.length) {
    warn('CONTENT_REDUCED', `Process shows ${steps.length} of ${all.length} steps.`);
  }

  const geo = layout.process({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    count: steps.length || 1,
  });

  placeHeader(ctx, geo);
  if (!steps.length) {
    addBody(ctx, geo.body, { paragraph: true });
    return;
  }

  geo.steps.forEach((step, index) => {
    addPanel(slide, { box: step.box, theme, fill: helpers.mix(theme.background, theme.primary, 0.07) });
    addBadge(slide, {
      box: step.badge,
      theme,
      label: index + 1,
      color: theme.primary,
    });
    const result = addText(slide, {
      text: steps[index] || '',
      box: step.text,
      theme,
      fontSize: TYPE.small,
      fontFace: theme.fontBody,
      color: theme.text,
      align: 'center',
      maxLines: 3,
      minFontSize: 8,
    });
    if (result.overflow) warn('TEXT_OVERFLOW', 'A process step could not fit and was shortened.');

    // Arrow to the next step when both sit on the same row.
    const next = geo.steps[index + 1];
    if (next && Math.abs(next.box.y - step.box.y) < 0.01) {
      addArrow(slide, {
        x: step.box.x + step.box.w + 0.03,
        y: step.box.y + step.box.h / 2,
        w: Math.max(0.06, 0.2 - 0.06),
        theme,
      });
    }
  });
}

function renderQuote(ctx) {
  const { slide, entry, theme, warn } = ctx;
  const quoteText = helpers.normalizeText(entry.bodyContent) || helpers.normalizeText(entry.keyPoints?.[0]);
  const attribution = helpers.normalizeText(entry.subtitle);
  const geo = layout.quote({ theme, title: entry.title });
  placeHeader(ctx, geo);

  addText(slide, {
    text: '“',
    box: geo.markBox,
    theme,
    fontSize: 60,
    fontFace: theme.fontHeading,
    color: theme.accent,
    maxLines: 1,
  });
  const result = addText(slide, {
    text: quoteText,
    box: geo.quoteBox,
    theme,
    fontSize: TYPE.quote,
    fontFace: theme.fontHeading,
    color: theme.text,
    italic: true,
    valign: 'middle',
    minFontSize: 13,
  });
  if (result.overflow) warn('TEXT_OVERFLOW', 'The quote was shortened to fit the slide.');
  if (attribution) {
    addText(slide, {
      text: `— ${attribution}`,
      ...textPlacement(entry, 'subtitle', geo.attributionBox),
      theme,
      fontSize: TYPE.small + 1,
      fontFace: theme.fontBody,
      color: theme.mutedText,
      align: entry.textPlacement?.subtitle?.align ?? 'right',
      maxLines: 1,
    });
  }
}

function renderImage(ctx) {
  const { slide, entry, theme, documents, warn, limits, meta, slideNumber } = ctx;
  const candidates = imageCandidatesFor({
    slide: entry,
    sourceDocuments: documents,
    limit: limits.maxImagesPerSlide,
  });
  const chosen = candidates[0] || null;

  const geo = layout.imageWithText({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    hasImage: Boolean(chosen),
  });

  placeHeader(ctx, geo);
  if (chosen) {
    const placed = addImageElement(slide, { box: geo.image, theme, image: chosen.image });
    if (!placed.placed) {
      warn(
        placed.reason === 'unsupported' ? 'UNSUPPORTED_CONTENT' : 'MISSING_IMAGE',
        placed.reason === 'unsupported'
          ? `Image "${chosen.fileName}" uses an unsupported format and was skipped.`
          : `Image "${chosen.fileName}" could not be resolved and was skipped.`,
      );
    } else {
      meta.images.push({
        slideNumber,
        fileName: chosen.fileName,
        contentType: chosen.image.contentType,
      });
    }
  } else {
    warn(
      'MISSING_IMAGE',
      'No image from the source documents could be resolved for this slide; it was rendered as text.',
    );
  }

  addBody(ctx, geo.text, { paragraph: true });
}

function renderConclusion(ctx) {
  const { slide, entry, theme } = ctx;
  const subtitle = helpers.normalizeText(entry.subtitle);
  const geo = layout.conclusion({
    theme,
    title: entry.title,
    kicker: 'Conclusion',
  });

  placeHeader(ctx, geo, 'Conclusion');
  addBody(ctx, geo.body, { fontSize: TYPE.body + 1 });

  if (subtitle) {
    addBlock(slide, { box: geo.cta, theme, color: theme.primary, radius: theme.cornerRadius });
    addText(slide, {
      text: subtitle,
      ...textPlacement(entry, 'subtitle', { x: geo.cta.x + 0.16, y: geo.cta.y, w: geo.cta.w - 0.32, h: geo.cta.h }),
      theme,
      fontSize: TYPE.small + 1,
      fontFace: theme.fontBody,
      color: theme.background,
      bold: true,
      align: entry.textPlacement?.subtitle?.align ?? 'center',
      valign: 'middle',
      maxLines: 1,
    });
  }
}

function renderAppendix(ctx) {
  const { entry, theme, documents } = ctx;
  const geo = layout.titleAndBody({
    theme,
    title: entry.title,
    subtitle: helpers.normalizeText(entry.subtitle),
    kicker: 'Appendix',
  });

  // An appendix prefers the raw grid it was cited for; otherwise it lists
  // the remaining points as text.
  if (entry.tableRecommendation || entry.tableData) {
    const data = entry.tableData ?? deriveTableData({ slide: entry, sourceDocuments: documents });
    if (data) {
      renderTable(ctx);
      return;
    }
  }
  placeHeader(ctx, geo, 'Appendix');
  addBody(ctx, geo.body, { fontSize: 13 });
}

/** type → handler. Every PLAN_SLIDE_TYPES entry must exist here. */
const HANDLERS = {
  title: renderTitle,
  agenda: renderAgenda,
  section: renderSection,
  'executive-summary': renderExecutiveSummary,
  text: renderTextSlide,
  comparison: renderComparison,
  metric: renderMetric,
  chart: renderChart,
  table: renderTable,
  timeline: renderTimeline,
  process: renderProcess,
  quote: renderQuote,
  image: renderImage,
  conclusion: renderConclusion,
  appendix: renderAppendix,
};

/** Source-reference footer (never on the title slide unless cited). */
function placeFooter(ctx) {
  const { slide, entry, theme, warn } = ctx;
  const references = entry.sourceReferences || [];
  if (!references.length) return;

  const footer = layout.footerBox(true);
  const { text, missing } = helpers.formatSourceFooter(references);

  if (missing > 0) {
    warn(
      'MISSING_SOURCE_REFERENCE',
      `${missing} source reference(s) on this slide had no resolvable file or label and were left out of the footer.`,
    );
  }
  if (!text) return;

  addRule(slide, {
    x: footer.x,
    y: footer.y - 0.06,
    w: footer.w,
    theme,
    color: helpers.mix(theme.background, theme.primary, 0.18),
    thickness: 0.012,
  });
  addText(slide, {
    text,
    box: footer,
    theme,
    fontSize: FOOTER.fontSize,
    fontFace: theme.fontBody,
    color: theme.mutedText,
    align: 'left',
    valign: 'middle',
    maxLines: 1,
    minFontSize: 6.5,
  });
}

/** Speaker notes → PPTX notes slides (never visible on the slide itself). */
function placeNotes(ctx) {
  const notes = helpers.normalizeNotes(ctx.entry.speakerNotes);
  if (notes) ctx.slide.addNotes(notes);
}

/**
 * Render a validated PresentationPlan into a PPTX buffer.
 *
 * @param {{ presentationPlan: object, sourceDocuments?: object[],
 *           theme?: string|object, limits?: object }} input
 * @returns {Promise<{ buffer: Buffer, warnings: object[], slideCount: number,
 *   theme: {id,name}, rendererVersion: string, meta: object }>}
 * @throws {RenderError} when the plan fails schema validation.
 */
export async function renderPresentation({
  presentationPlan,
  sourceDocuments = [],
  visualExports = [],
  theme: themeInput,
  limits: limitsInput = {},
}) {
  const parsed = renderPlanSchema.safeParse(presentationPlan);
  if (!parsed.success) {
    const first = parsed.error.issues?.[0];
    throw new RenderError(
      `The presentation plan is invalid and cannot be rendered${first ? ` (${first.path.join('.') || 'plan'}: ${first.message})` : ''}.`,
    );
  }
  const plan = parsed.data;
  const limits = resolveLimits(limitsInput);
  const warnings = [];
  const seenWarnings = new Set();

  const addWarning = (code, message, slideNumber) => {
    const key = `${code}|${slideNumber}|${message}`;
    if (seenWarnings.has(key)) return;
    seenWarnings.add(key);
    if (warnings.length >= limits.maxWarningsPerGeneration) return;
    warnings.push({ code, slideNumber, message });
  };

  const baseTheme = applyFontFallback(resolveTheme(themeInput), (code, message) =>
    addWarning(code, message, 0),
  );

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = helpers.truncate(helpers.normalizeText(plan.title), 200);
  pptx.subject = helpers.truncate(helpers.normalizeText(plan.objective), 255);
  pptx.author = 'SlideForge';
  pptx.company = 'SlideForge';
  pptx.revision = 1;

  const allSlides = plan.slides;
  const slides = allSlides.slice(0, limits.maxSlidesPerPresentation);
  if (slides.length < allSlides.length) {
    addWarning(
      'CONTENT_REDUCED',
      `The plan has ${allSlides.length} slides; only the first ${limits.maxSlidesPerPresentation} were rendered.`,
      0,
    );
  }

  const meta = { charts: [], tables: [], images: [] };
  const assetIds = new Set(slides.flatMap(({ design }) => [design?.asset?.id, design?.material?.second?.id].filter(Boolean)));
  const pictures = new Map(await Promise.all([...assetIds].map(async (id) => [id, await loadDesignPicture(id)])));
  const visualAssets = new Map();
  const ownedMedia = new Map();
  for (const { asset, mediaKey, data } of visualExports) {
    const key = pictureKey(asset.ref);
    visualAssets.set(key, asset);
    ownedMedia.set(key, mediaKey);
    pictures.set(key, data);
  }
  if (pinnedPictures({ slides }).some((ref) => !visualAssets.has(pictureKey(ref)))) {
    throw new RenderError('A pinned source picture is unavailable.');
  }
  let notesCount = 0;

  slides.forEach((entry, index) => {
    const slideNumber = index + 1;
    const slide = pptx.addSlide();
    slide.background = { fill: baseTheme.background };
    const warn = (code, message) => addWarning(code, message, slideNumber);

    const resolved = resolveDesignSlide(entry, plan, {
      pictureAvailable: pictures.has(entry.design?.asset?.id), hasPicture: (id) => pictures.has(id), visualAssets,
    });
    if (resolved) {
      const notes = helpers.normalizeNotes(entry.speakerNotes);
      addResolvedSlide(slide, resolved, pictures, notes, ownedMedia);
      for (const { code, message } of resolved.diagnostics) warn(code, message);
      for (const element of resolved.elements) {
        if (element.kind === 'chart') meta.charts.push({ slideNumber, chartType: element.chartType, source: element.data.source });
        if (element.kind === 'table') meta.tables.push({ slideNumber, rows: element.data.rows.length, columns: element.data.header.length });
        if (element.kind === 'image') meta.images.push({ slideNumber, asset: element.asset.id });
      }
      if (notes || resolved.diagnostics.length || entry.design.pictures && resolved.overflowNotes.length) notesCount += 1;
      return;
    }

    const ctx = {
      pptx,
      slide,
      entry,
      plan,
      theme: baseTheme,
      documents: sourceDocuments,
      warn,
      limits,
      meta,
      slideNumber,
      index,
      total: slides.length,
    };

    const handler = Object.hasOwn(HANDLERS, entry.type) ? HANDLERS[entry.type] : null;
    if (handler) {
      handler(ctx);
    } else {
      warn('UNSUPPORTED_CONTENT', `Slide type "${entry.type}" is not supported; rendered as a text slide.`);
      renderTextSlide(ctx);
    }

    placeFooter(ctx);
    placeNotes(ctx);
    if (helpers.normalizeNotes(entry.speakerNotes)) notesCount += 1;
  });

  const buffer = await repairPackageObjectIds(await pptx.write({ outputType: 'nodebuffer' }));

  return {
    buffer,
    warnings,
    slideCount: slides.length,
    theme: { id: baseTheme.id || 'custom', name: baseTheme.name || 'Custom' },
    rendererVersion: RENDERER_VERSION,
    meta,
    notesCount,
  };
}

/** The controlled type list, re-exported for validation/tests. */
export const RENDERABLE_SLIDE_TYPES = PLAN_SLIDE_TYPES;

export default { renderPresentation, RenderError, RENDERABLE_SLIDE_TYPES };
