import { readFile } from 'node:fs/promises';
import { editionArt } from '../design/editionArt.js';
import { addVisualizationChart } from './visualizationPptx.js';

const media = Object.freeze({
  'repair-lamp': new URL('../design/assets/repair-lamp-v1.png', import.meta.url),
  'repair-lamp-mono': new URL('../design/assets/repair-lamp-mono-v1.png', import.meta.url),
  ...Object.fromEntries(Object.keys(editionArt).map((id) => [id, new URL(`../design/assets/editions/${id}.png`, import.meta.url)])),
});
const pictures = new Map();
export function loadDesignPicture(id) {
  // No picture pin uses the intertitle. A missing deployed file for a valid
  // pin is an export failure: the browser may still have that revision.
  if (!Object.hasOwn(media, id)) throw new Error('Unavailable pinned picture.');
  if (!pictures.has(id)) pictures.set(id, readFile(media[id]).then((bytes) => `image/png;base64,${bytes.toString('base64')}`));
  return pictures.get(id);
}

function placeChart(slide, element, options) {
  if (element.visual) return addVisualizationChart(slide, element, options);
  const { data, scale, style, typography, points } = element;
  const line = element.chartType === 'line';
  slide.addChart(line ? 'line' : 'bar', data.series.map(({ name, values }) => ({ name, values, labels: data.categories })), {
    ...options, barDir: 'col', catAxisLabelPos: 'low', catAxisLabelRotate: 0, barGapWidthPct: 72, layout: element.plot,
    showLegend: data.series.length > 1, legendPos: 'b', legendFontFace: typography.face, legendFontSize: points,
    showValue: false, displayBlanksAs: 'gap',
    catAxisLabelFontFace: typography.face, catAxisLabelFontSize: points, catAxisLabelColor: style.ink,
    valAxisLabelFontFace: typography.face, valAxisLabelFontSize: points, valAxisLabelColor: style.ink,
    valAxisMinVal: scale.min, valAxisMaxVal: scale.max, valAxisMajorUnit: scale.step, valAxisNumFmt: '0.###',
    catAxisLineColor: style.grid, valAxisLineColor: style.grid,
    valGridLine: { color: style.grid, width: 0.5 }, catGridLine: { style: 'none' },
    chartColors: style.series, chartArea: { fill: { color: style.fill }, roundedCorners: false },
    ...(line && { lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 4, lineSmooth: false }),
  });
}

function placeTable(slide, element, options) {
  const { rows, style, typography, columnWidth, rowHeights, points } = element;
  const cells = rows.map((row, index) => row.map(({ lines, align }) => ({
    text: lines.lines.join('\n'),
    options: { align, bold: index === 0 || Boolean(element.rowRoles?.[index - 1]),
      fill: { color: element.rowRoles?.[index - 1] ? style.stripe : index % 2 === 0 ? style.stripe : style.fill },
      ...(element.rowRoles?.[index - 1] && { border: [
        { type: 'solid', color: style.ink, pt: .9 }, { type: 'solid', color: style.border, pt: .5 },
        { type: 'solid', color: style.border, pt: .5 }, { type: 'solid', color: style.border, pt: .5 },
      ] }),
    },
  })));
  slide.addTable(cells, {
    ...options, colW: rows[0].map(() => columnWidth), rowH: rowHeights,
    autoPage: false, fontFace: typography.face, rtlMode: typography.direction === 'rtl',
    fontSize: points, color: style.ink, valign: 'middle', margin: [1, 4, 1, 4],
    border: { type: 'solid', color: style.border, pt: 0.5 },
  });
}

export function addResolvedSlide(slide, scene, pictures, notes, ownedMedia) {
  slide.background = { fill: scene.background };
  for (const element of scene.elements) {
    const options = { ...element.box, objectName: `sf:${element.id}` };
    if (element.kind === 'shape') {
      const { geometry = 'rect', fill } = element.style;
      if (geometry === 'connector') {
        const { dx, dy, weight } = element.style;
        slide.addShape('line', { ...options, w: Math.abs(dx), h: Math.abs(dy), flipH: dx < 0, flipV: dy < 0,
          line: { color: fill, width: weight, endArrowType: 'triangle' } });
      } else if (geometry === 'line') {
        const { x, y, w, h } = options;
        const horizontal = w >= h;
        slide.addShape('line', {
          ...options, x: x + (horizontal ? 0 : w / 2), y: y + (horizontal ? h / 2 : 0),
          w: horizontal ? w : 0, h: horizontal ? 0 : h, line: { color: fill, width: Math.min(w, h) * 72 },
        });
      } else slide.addShape(geometry, { ...options, fill: { color: fill }, line: { transparency: 100 } });
    } else if (element.kind === 'image') {
      const { x, y, w, h } = element.crop;
      const owned = element.asset.ref && ownedMedia.get(element.asset.id);
      const before = owned && slide._relsMedia.length;
      slide.addImage({
        ...options, w, h, data: pictures.get(element.asset.id), altText: element.asset.alt,
        sizing: { type: 'crop', x, y, w: element.box.w, h: element.box.h },
      });
      if (owned) {
        // PptxGenJS 4.0.1 creates a new relationship per picture. Share its
        // binary target by verified checksum without changing object or rIds.
        const relationship = slide._relsMedia[before];
        if (slide._relsMedia.length !== before + 1 || !relationship?.type.startsWith('image/')) {
          throw new Error('Unexpected native image relationship.');
        }
        relationship.Target = `../media/sf-${owned}.${relationship.extn}`;
      }
    } else if (element.kind === 'text' && element.fit.status !== 'overflow') {
      slide.addText(element.fit.lines.join('\n'), {
        ...options, fontFace: element.typography.face, fontSize: element.fit.points,
        bold: element.typography.weight === 700, color: element.color,
        align: element.align, rtlMode: element.typography.direction === 'rtl', wrap: false,
        valign: 'top', margin: 0, lineSpacing: element.fit.leading, paraSpaceAfter: 0,
      });
    } else if (element.kind === 'chart') {
      placeChart(slide, element, options);
    } else if (element.kind === 'table') {
      placeTable(slide, element, options);
    }
  }
  const parts = [notes, ...scene.diagnostics.map(({ message, code }) => `${code}: ${message}`), ...scene.overflowNotes].filter(Boolean);
  if (parts.length) slide.addNotes(parts.join('\n'));
}
