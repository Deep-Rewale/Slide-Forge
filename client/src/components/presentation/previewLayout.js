import * as layout from '../../../../server/src/services/presentation/pptx/pptxLayoutEngine.js';
import { bodyTextBoxes, normalizeBox, textPlacement } from '../../../../server/src/services/presentation/planEditing.js';
import { fitText, formatSourceFooter, normalizeText } from '../../../../server/src/services/presentation/pptx/pptxHelpers.js';

export function previewLayout(slide, plan, theme, asset) {
  const { type, keyPoints, title, bodyContent } = slide;
  const points = keyPoints.filter(Boolean);
  const subtitle = normalizeText(slide.subtitle || (type === 'title' ? plan.subtitle : ''));
  const args = { theme, title, subtitle };
  const items = [];
  const add = (kind, box, value, extra = {}) => {
    if (box) items.push({ kind, box, value, ...extra });
  };
  const text = (name, box, value, pt, align = 'left') => {
    if (!box) return;
    const position = textPlacement(slide, name, box);
    const heading = name === 'title';
    const fitted = fitText({
      text: value, boxWidth: position.box.w, boxHeight: position.box.h, fontSize: pt,
      fontFace: heading ? theme.fontHeading : theme.fontBody,
      minFontSize: heading && ['title', 'section'].includes(type) ? 24 : 8,
      maxLines: heading ? 2 : name === 'subtitle' ? (['title', 'section'].includes(type) ? 2 : 1) : null,
    });
    add(name, position.box, fitted.text, { pt: fitted.fontSize, align: position.align ?? align, movable: true });
  };
  const body = (box, ordered = false) => {
    const boxes = bodyTextBoxes(box, Boolean(bodyContent) && !ordered, points.length > 0);
    if (points.length) add('keyPoints', boxes.points, points.slice(0, 8), { ordered });
    if (bodyContent && !ordered) text('bodyContent', boxes.paragraph, bodyContent, points.length ? 12 : 14);
  };
  const header = (geo, { showSubtitle = true, pt = 26 } = {}) => {
    text('title', geo.titleBox, title, pt);
    if (showSubtitle && subtitle) text('subtitle', geo.subtitleBox, subtitle, 13);
    add('accent', geo.ruleBox ?? geo.accentBar);
  };

  switch (type) {
    case 'title': {
      const geo = layout.fullTitle({ theme, hasSubtitle: Boolean(subtitle), hasFooter: slide.sourceReferences.length > 0 });
      header(geo, { pt: 40 });
      add('meta', geo.metaBox, [plan.objective, plan.audience && `For ${plan.audience}`].filter(Boolean).join(' · '));
      break;
    }
    case 'section': {
      const geo = layout.sectionDivider({ theme, hasFooter: true });
      header(geo, { pt: 34 });
      add('accent', geo.rail);
      add('eyebrow', geo.indexBox, 'SECTION');
      break;
    }
    case 'comparison': {
      const geo = layout.comparison(args);
      header(geo);
      if (!points.length) body(geo.left);
      else {
        const split = Math.ceil(points.length / 2);
        add('keyPoints', geo.left, points.slice(0, split));
        add('keyPoints', geo.right, points.slice(split));
      }
      add('divider', geo.divider);
      break;
    }
    case 'metric': {
      const geo = layout.metricCards({ ...args, count: points.length || 1 });
      header(geo);
      if (!points.length) body(geo.body);
      else geo.cards.forEach((box, index) => add('metric', box, points[index]));
      break;
    }
    case 'chart': {
      const geo = layout.chartWithInsight({ ...args, insights: points.length });
      header(geo);
      add('chart', geo.chart, slide.chartData ?? asset);
      add('keyPoints', geo.insight, points.slice(0, geo.insightCount), { panel: true });
      break;
    }
    case 'table':
    case 'appendix': {
      const data = slide.tableData ?? asset;
      const hasTable = type === 'table' || Boolean(data);
      const geo = hasTable ? layout.tableRegion(args) : layout.titleAndBody({ ...args, kicker: 'Appendix' });
      header(geo);
      if (data) add('table', geo.table, data);
      else {
        if (!hasTable) add('eyebrow', geo.kickerBox, 'APPENDIX');
        body(geo.body);
      }
      break;
    }
    case 'timeline':
    case 'process': {
      const timeline = type === 'timeline';
      const count = Math.max(1, Math.min(timeline ? 6 : 8, points.length));
      const geo = timeline ? layout.timeline({ ...args, count }) : layout.process({ ...args, count });
      header(geo);
      if (!points.length) {
        body(geo.body);
      } else if (timeline) {
        add('divider', geo.rail);
        geo.nodes.forEach(({ text: box, marker }, index) => {
          add('dot', marker);
          add('step', box, points[index]);
        });
      } else {
        geo.steps.forEach(({ text: box, badge, box: background }, index) => {
          add('panel', background);
          add('badge', badge, index + 1);
          add('step', box, points[index]);
        });
      }
      break;
    }
    case 'quote': {
      const geo = layout.quote({ ...args, subtitle: '' });
      header(geo, { showSubtitle: false });
      add('eyebrow', geo.markBox, '“', { pt: 48 });
      add(bodyContent ? 'bodyContent' : 'keyPoints', geo.quoteBox, normalizeText(bodyContent || points[0]), { pt: 20, quote: true });
      if (subtitle) text('subtitle', geo.attributionBox, `— ${subtitle}`, 12, 'right');
      break;
    }
    case 'image': {
      const geo = layout.imageWithText({ ...args, hasImage: Boolean(asset) });
      header(geo);
      add('image', geo.image, asset);
      body(geo.text);
      break;
    }
    case 'conclusion': {
      const geo = layout.conclusion({ ...args, subtitle: '', kicker: 'Conclusion' });
      header(geo, { showSubtitle: false });
      add('eyebrow', geo.kickerBox, 'CONCLUSION');
      body(geo.body);
      if (subtitle) {
        add('panel', geo.cta);
        text('subtitle', { x: geo.cta.x + 0.16, y: geo.cta.y, w: geo.cta.w - 0.32, h: geo.cta.h }, subtitle, 12, 'center');
      }
      break;
    }
    default: {
      const kicker = type === 'executive-summary' ? 'Executive summary' : '';
      const geo = layout.titleAndBody({ ...args, kicker });
      header(geo);
      if (kicker) add('eyebrow', geo.kickerBox, kicker);
      body(geo.body, type === 'agenda');
    }
  }
  const footer = formatSourceFooter(slide.sourceReferences).text;
  if (footer) add('footer', layout.footerBox(true), footer);
  return items.map((item) => ({ ...item, rect: normalizeBox(item.box) }));
}
