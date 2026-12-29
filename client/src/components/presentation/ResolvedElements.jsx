import { useId } from 'react';
import lamp from '../../../../server/src/services/presentation/design/assets/repair-lamp-v1.png';
import lampMono from '../../../../server/src/services/presentation/design/assets/repair-lamp-mono-v1.png';
import { normalizeBox } from '../../../../server/src/services/presentation/planEditing.js';
import './design-fonts/fonts.css';
import VisualizationChart from './VisualizationChart.jsx';
import SourcePicture from './SourcePicture.jsx';

const percent = (value) => `${value * 100}%`;
const size = (points) => `${points / 7.2}cqw`;
const editions = import.meta.glob('../../../../server/src/services/presentation/design/assets/editions/*.png',
  { eager: true, query: '?url', import: 'default' });
const media = {
  'repair-lamp': lamp, 'repair-lamp-mono': lampMono,
  ...Object.fromEntries(Object.entries(editions).map(([file, url]) => [file.split('/').at(-1).slice(0, -4), url])),
};
const polygons = {
  triangle: 'polygon(50% 0, 100% 100%, 0 100%)',
  diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
};
const face = (type) => [
  type.fallback && `"SlideForge ${type.face}"`, `"${type.face}"`, type.fallback && `"${type.fallback}"`, 'sans-serif',
].filter(Boolean).join(', ');

export function resolvedCanvasItems(scene) {
  const { width, height } = scene.canvas;
  const elements = scene.visualizationReview ? [...scene.elements].sort((a, b) =>
    (a.readingOrder ?? -1) - (b.readingOrder ?? -1)) : scene.elements;
  return elements.map((element) => {
    const { box, slot, fit, typography, kind, style } = element;
    return {
      id: element.id, kind: slot === 'hero' || slot === 'hero-secondary' ? 'image' : slot, element,
      rect: { x: box.x / width, y: box.y / height, w: box.w / width, h: box.h / height },
      pt: fit?.points, align: element.align, movable: Boolean(element.overrideRegion),
      ...(element.overrideRegion && { region: normalizeBox(element.overrideRegion) }),
      passive: ['background', 'decoration', 'diagnostic'].includes(element.role),
      style: { zIndex: element.z, ...(typography && { fontFamily: face(typography) }),
         ...(kind === 'shape' && style.geometry !== 'connector' && {
          background: `#${style.fill}`, ...(style.geometry === 'ellipse' && { borderRadius: '50%' }),
          ...(polygons[style.geometry] && { clipPath: polygons[style.geometry] }),
          ...(style.geometry === 'hexagon' && { clipPath: `polygon(${Math.min(1, box.h / box.w) * 25}% 0, ${100 - Math.min(1, box.h / box.w) * 25}% 0, 100% 50%, ${100 - Math.min(1, box.h / box.w) * 25}% 100%, ${Math.min(1, box.h / box.w) * 25}% 100%, 0 50%)` }),
         }),
         ...(kind === 'shape' && style.geometry === 'connector' && { overflow: 'visible' }),
        ...(kind === 'text' && { color: `#${element.color}`, lineHeight: size(fit.leading),
          fontWeight: typography.weight, direction: typography.direction, whiteSpace: 'pre' }) },
    };
  });
}

function EvidenceChart({ element }) {
  const { data, scale, style, points, box, plot, unit } = element;
  const width = box.w * 72;
  const height = box.h * 72;
  const x0 = width * plot.x;
  const y0 = height * plot.y;
  const y1 = height * (plot.y + plot.h);
  const plotWidth = width * plot.w;
  const y = (value) => y1 - (value - scale.min) / (scale.max - scale.min) * (y1 - y0);
  const step = plotWidth / data.categories.length;
  const line = element.chartType === 'line';
  const cx = (index) => x0 + (index + 0.5) * step;
  const barWidth = step * 0.58 / data.series.length;
  const ticks = Array.from({ length: Math.round((scale.max - scale.min) / scale.step) + 1 },
    (_, index) => Number((scale.min + index * scale.step).toPrecision(12)));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" role="img"
      aria-label={`${line ? 'Line' : 'Column'} chart (${unit}): ${data.series.map(({ name }) => name).join(', ')}`}
      style={{ display: 'block', background: `#${style.fill}`, ...(element.typography.fallback && { fontFamily: face(element.typography) }) }}
      fontSize={points} fill={`#${style.ink}`}>
      {ticks.map((value) => <g key={value}>
        <line x1={x0} x2={x0 + plotWidth} y1={y(value)} y2={y(value)} stroke={`#${style.grid}`} strokeWidth={value === 0 ? 1.3 : 0.6} />
        <text x={x0 - 5} y={y(value) + 3} textAnchor="end">{value}</text>
      </g>)}
      {line && data.series.map(({ name, values }, series) => (
        <g key={name} stroke={`#${style.series[series]}`}>
          <path fill="none" strokeWidth="2" d={values.map((value, index) => value === null ? ''
            : `${index === 0 || values[index - 1] === null ? 'M' : 'L'} ${cx(index)} ${y(value)}`).join(' ')} />
          {values.map((value, index) => value === null ? null : <circle key={index} cx={cx(index)} cy={y(value)} r="2.3" fill={`#${style.series[series]}`} />)}
        </g>
      ))}
      {data.categories.map((label, index) => <g key={index} transform={`translate(${cx(index)} 0)`}>
        <text y={y1 + 17} textAnchor="middle">{label}</text>
        {!line && data.series.map(({ values, name }, series) => values[index] === null ? null : (
          <rect key={series} x={barWidth * (series - data.series.length / 2)} y={Math.min(y(values[index]), y(0))}
            width={barWidth} height={Math.abs(y(values[index]) - y(0))} fill={`#${style.series[series]}`}>
            <title>{`${name}, ${label}: ${values[index]} ${unit}`}</title>
          </rect>
        ))}
      </g>)}
      {data.series.length > 1 && data.series.map(({ name }, index) => (
        <g key={name} transform={`translate(${x0 + index * plotWidth / data.series.length} ${height - 8})`}>
          <rect width="8" height="8" y="-8" fill={`#${style.series[index]}`} />
          <text x="13">{name}</text>
        </g>
      ))}
    </svg>
  );
}

function EvidenceTable({ element }) {
  const { rows, box, rowHeights, points, style } = element;
  function cells(row, Cell) {
    return row.map(({ lines, align }, column) => <Cell key={column} style={{
      textAlign: align, border: `1px solid #${style.border}`, padding: `0 ${size(4)}`, whiteSpace: 'pre',
    }}>{lines.lines.join('\n')}</Cell>);
  }
  function rowStyle(index) {
    const role = element.rowRoles?.[index - 1];
    return { height: percent(rowHeights[index] / box.h), background: `#${index % 2 === 0 || role ? style.stripe : style.fill}`,
      ...(role && { fontWeight: 700, borderTop: `${size(.9)} solid #${style.ink}` }) };
  }
  return (
    <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%', height: '100%',
      color: `#${style.ink}`, fontSize: size(points), lineHeight: size(points * 1.16) }}>
      <thead><tr style={rowStyle(0)}>{cells(rows[0], 'th')}</tr></thead>
      <tbody>{rows.slice(1).map((row, index) => <tr key={index} style={rowStyle(index + 1)}>{cells(row, 'td')}</tr>)}</tbody>
    </table>
  );
}

export default function ResolvedElement({ element }) {
  const marker = `arrow-${useId()}`;
  const { kind, crop, box, fit, asset } = element;
  if (kind === 'image') {
    const style = { position: 'absolute', maxWidth: 'none', objectFit: 'fill',
      left: percent(-crop.x / box.w), top: percent(-crop.y / box.h),
      width: percent(crop.w / box.w), height: percent(crop.h / box.h) };
    return asset.ref ? <SourcePicture asset={asset} style={style} reportMissing />
      : <img src={media[asset.id]} alt={asset.alt} draggable={false} style={style} />;
  }
  if (kind === 'shape' && element.style.geometry === 'connector') {
    const { dx, dy, weight, fill } = element.style;
    const w = box.w * 72, h = box.h * 72;
    return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" style={{ overflow: 'visible' }}
      role="img" aria-label={element.relationship.label}>
      <defs><marker id={marker} markerWidth="5" markerHeight="5" refX="4.7" refY="2.5" orient="auto">
        <path d="M 0 0 L 5 2.5 L 0 5 Z" fill={`#${fill}`} />
      </marker></defs>
      <line x1={dx < 0 ? w : 0} y1={dy < 0 ? h : 0} x2={dx > 0 ? w : 0} y2={dy > 0 ? h : 0}
        stroke={`#${fill}`} strokeWidth={weight} markerEnd={`url(#${marker})`} />
    </svg>;
  }
  if (kind === 'chart') return element.visual
    ? <VisualizationChart element={element} fontFamily={face(element.typography)} /> : <EvidenceChart element={element} />;
  if (kind === 'table') return <EvidenceTable element={element} />;
  if (kind === 'text') return fit.lines.join('\n');
  return null;
}
