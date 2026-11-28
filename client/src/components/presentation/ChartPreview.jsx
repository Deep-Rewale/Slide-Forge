import { chartPalette } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import { chartForType } from '../../../../server/src/services/presentation/planEditing.js';

const W = 360;
const H = 180;
const pad = 26;

function CircularChart({ series, type, palette }) {
  const total = series.values.reduce((sum, value) => sum + (value ?? 0), 0);
  let position = 0;
  return (
    <g transform="rotate(-90 180 92)">
      {series.values.map((value, index) => {
        const percent = (value ?? 0) / total * 100;
        const start = position;
        position += percent;
        return (
          <circle key={index} cx="180" cy="92" r={type === 'pie' ? 38 : 58}
            fill="none" pathLength="100" stroke={palette[index % palette.length]}
            strokeWidth={type === 'pie' ? 76 : 28} strokeDasharray={`${percent} 100`} strokeDashoffset={-start} />
        );
      })}
    </g>
  );
}

function AxisChart({ data, type, palette }) {
  const { series, categories } = data;
  const all = series.flatMap(({ values }) => values.filter((value) => value !== null));
  const min = Math.min(0, ...all);
  const max = Math.max(0, ...all);
  const ratio = (value) => (value - min) / (max - min || 1);
  const y = (value) => H - pad - ratio(value) * (H - pad * 2);
  const x = (value) => pad + ratio(value) * (W - pad * 2);
  const step = (W - pad * 2) / categories.length;
  const horizontalStep = (H - pad * 2) / categories.length;
  const isScatter = type === 'scatter';
  const axisX = data.xValues?.filter((value) => value !== null) ?? [];
  const lowerX = Math.min(...axisX);
  const upperX = Math.max(...axisX);
  const pointX = (index) => isScatter
    ? pad + (data.xValues[index] - lowerX) / (upperX - lowerX || 1) * (W - pad * 2)
    : pad + (index + 0.5) * step;
  return (
    <>
      {type === 'horizontalBar'
        ? <line x1={x(0)} x2={x(0)} y1={pad} y2={H - pad} />
        : <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} />}
      {series.map(({ values }, index) => {
        const color = palette[index];
        if (type === 'column' || type === 'horizontalBar') {
          const horizontal = type === 'horizontalBar';
          const width = (horizontal ? horizontalStep : step) * 0.75 / series.length;
          return values.map((value, slot) => value === null ? null : (
            <rect key={`${index}:${slot}`} stroke="none" fill={color}
              x={horizontal ? Math.min(x(0), x(value)) : pointX(slot) + (index - series.length / 2) * width}
              y={horizontal ? pad + (slot + 0.5) * horizontalStep + (index - series.length / 2) * width : Math.min(y(0), y(value))}
              width={horizontal ? Math.abs(x(0) - x(value)) : width}
              height={horizontal ? width : Math.abs(y(0) - y(value))} />
          ));
        }
        const points = values.map((value, slot) => value !== null && (!isScatter || data.xValues[slot] !== null)
          ? [pointX(slot), y(value)] : null);
        const segments = [];
        let current = [];
        for (const point of [...points, null]) {
          if (point) current.push(point);
          else if (current.length) {
            segments.push(current);
            current = [];
          }
        }
        return (
          <g key={index} stroke={color}>
            {!isScatter && segments.map((segment, part) => (
              <polyline key={part} strokeWidth="2" fill={type === 'area' ? `${color}44` : 'none'}
                points={(type === 'area' ? [[segment[0][0], y(0)], ...segment, [segment.at(-1)[0], y(0)]] : segment).join(' ')} />
            ))}
            {points.map((point, slot) => point && <circle key={slot} cx={point[0]} cy={point[1]} r="3" fill={color} />)}
          </g>
        );
      })}
      {!isScatter && categories.map((label, index) => (
        index % Math.ceil(categories.length / 5) === 0 && (
          <text key={index} stroke="none" fill="currentColor" fontSize="9"
            x={type === 'horizontalBar' ? 2 : pointX(index)}
            y={type === 'horizontalBar' ? pad + (index + 0.5) * horizontalStep : H - 12}
            textAnchor={type === 'horizontalBar' ? 'start' : 'middle'}>{label.slice(0, 13)}</text>
        )
      ))}
    </>
  );
}

export default function ChartPreview({ data: input, type, theme }) {
  const data = chartForType(input, type);
  if (!data) return <span className="deck-slide-placeholder">No usable chart data</span>;
  const circular = type === 'pie' || type === 'doughnut';
  const palette = chartPalette(theme, 8).map((color) => `#${color}`);
  const labels = circular ? data.categories : data.series.map(({ name }) => name);
  return (
    <div className="deck-chart">
      {data.title && <strong>{data.title}</strong>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${type} chart: ${labels.join(', ')}`} stroke="currentColor">
        {circular ? <CircularChart series={data.series[0]} type={type} palette={palette} />
          : <AxisChart data={data} type={type} palette={palette} />}
      </svg>
      <div className="deck-chart-legend">
        {labels.slice(0, 8).map((label, index) => <span key={index}><i style={{ background: palette[index] }} />{label}</span>)}
      </div>
    </div>
  );
}
