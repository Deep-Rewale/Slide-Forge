import { axisTicks, horizontalChart, polar, stacked } from '../../../../server/src/services/presentation/design/visualization/charts.js';

function sectors(data, center, radius, hole) {
  const values = data.series[0].values;
  const total = values.reduce((sum, value) => sum + value, 0);
  const point = (angle, r) => [center[0] + Math.cos(angle) * r, center[1] + Math.sin(angle) * r];
  let start = -Math.PI / 2;
  return values.map((value) => {
    const end = start + value / total * 2 * Math.PI;
    const large = end - start > Math.PI ? 1 : 0;
    const path = `M ${point(start, radius)} A ${radius} ${radius} 0 ${large} 1 ${point(end, radius)}`
      + (hole ? ` L ${point(end, hole)} A ${hole} ${hole} 0 ${large} 0 ${point(start, hole)} Z` : ` L ${center} Z`);
    const label = point((start + end) / 2, radius * .77);
    start = end;
    return { path, label, value };
  });
}

export default function VisualizationChart({ element, fontFamily }) {
  const { chartType, box, data, scale, xScale, style, unit, visual, points, plot } = element;
  const sideways = horizontalChart(chartType);
  const round = polar(chartType);
  const stack = stacked(chartType);
  const width = box.w * 72, height = box.h * 72;
  const left = plot.x * width, top = plot.y * height, w = plot.w * width, h = plot.h * height;
  const x = (value, range = scale) => left + (value - range.min) / (range.max - range.min) * w;
  const y = (value) => top + h - (value - scale.min) / (scale.max - scale.min) * h;
  const marks = [];
  const pitch = (sideways ? h : w) / data.categories.length;
  const groupSize = pitch * .7;
  const names = round ? data.categories : visual.labels;
  const color = (series) => style.series[series % style.series.length];
  if (round) {
    const radius = Math.min(w, h) * .48;
    const slices = sectors(data, [left + w / 2, top + h / 2], radius, chartType === 'doughnut' ? radius * .54 : 0);
    slices.forEach(({ path, label, value }, index) => marks.push(<g key={names[index]}>
      <path d={path} fill={`#${color(index)}`} stroke={`#${style.fill}`} strokeWidth="1.1">
        <title>{`${names[index]}: ${value} ${unit}`}</title>
      </path>
      {visual.showValues && <text x={label[0]} y={label[1]} textAnchor="middle" fill={`#${visual.labelInk}`}>{value}</text>}
    </g>));
  } else {
    const offsets = data.categories.map(() => ({ positive: 0, negative: 0 }));
    data.series.forEach(({ values }, series) => {
      const curve = chartType === 'line' || chartType === 'area' || chartType === 'combination' && series === 1;
      if (curve || chartType === 'scatter') {
        const coords = values.map((value, i) => [xScale ? x(data.xValues[i], xScale) : left + (i + .5) * pitch, y(value)]);
        const path = values.map((value, i) => value === null ? ''
          : `${i === 0 || values[i - 1] === null ? 'M' : 'L'} ${coords[i].join(' ')}`).join(' ');
        const area = chartType === 'area';
        marks.push(<g key={`series-${series}`}>
          {chartType !== 'scatter' && <path d={area ? `${path} L ${coords.at(-1)[0]} ${y(0)} L ${coords[0][0]} ${y(0)} Z` : path}
            fill={area ? `#${color(series)}` : 'none'} fillOpacity={area ? .42 : 1} stroke={`#${color(series)}`} strokeWidth={style.line}
            strokeDasharray={series % 2 ? '5 3' : undefined} />}
          {!area && values.map((value, i) => value === null ? null : <circle key={i} cx={coords[i][0]} cy={coords[i][1]}
            r={2.7} fill={`#${color(series)}`}><title>{`${data.categories[i]} · ${data.series[series].name}: ${value} ${unit}`}</title></circle>)}
        </g>);
        return;
      }
      const count = stack || chartType === 'combination' ? 1 : data.series.length;
      values.forEach((value, i) => {
        if (value === null) return;
        const bank = value < 0 ? 'negative' : 'positive';
        const start = stack ? offsets[i][bank] : 0;
        if (stack) offsets[i][bank] += value;
        const across = (i + .5) * pitch - groupSize / 2 + (stack ? 0 : series) * groupSize / count;
        const extent = sideways ? [x(start), x(start + value)] : [y(start), y(start + value)];
        const lo = Math.min(...extent), span = Math.abs(extent[1] - extent[0]);
        const fill = visual.highlight === i ? style.ink : color(series);
        marks.push(<g key={`${series}-${i}`}>
          <rect x={sideways ? lo : left + across} y={sideways ? top + across : lo}
            width={sideways ? span : groupSize / count} height={sideways ? groupSize / count : span}
            fill={`#${fill}`} stroke={`#${style.fill}`} strokeWidth={count > 1 || stack ? .4 : 0}>
            <title>{`${data.categories[i]} · ${data.series[series].name}: ${value} ${unit}`}</title>
          </rect>
          {visual.showValues && (sideways
            ? <text x={extent[1] + (value < 0 ? -3 : 3)} y={top + across + groupSize / 2 + 3} textAnchor={value < 0 ? 'end' : 'start'}>{value}</text>
            : <text x={left + across + groupSize / 2} y={extent[1] + (value < 0 ? 11 : -3)} textAnchor="middle">{value}</text>)}
        </g>);
      });
    });
  }
  return <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" role="img"
    aria-label={`${chartType} chart (${unit}): ${data.title || visual.labels.join(', ')}`}
    style={{ display: 'block', background: `#${style.fill}`, fontFamily }} fontSize={points} fill={`#${style.ink}`}>
    <g fill={`#${style.ink}`}>
      {!round && axisTicks(scale).map((tick) => sideways ? <g key={tick}>
        <path d={`M ${x(tick)} ${top} v ${h}`} stroke={`#${tick === 0 ? style.ink : style.grid}`} strokeWidth=".55" />
        <text x={x(tick)} y={top + h + 14} textAnchor="middle">{tick}</text>
      </g> : <g key={tick}>
        <path d={`M ${left} ${y(tick)} h ${w}`} stroke={`#${tick === 0 ? style.ink : style.grid}`} strokeWidth=".55" />
        <text x={left - 5} y={y(tick) + 3} textAnchor="end">{tick}</text>
      </g>)}
      {!round && (xScale ? axisTicks(xScale) : data.categories).map((category, index) => <text key={category}
        x={sideways ? left - 6 : xScale ? x(category, xScale) : left + (index + .5) * pitch}
        y={sideways ? top + (index + .5) * pitch + 3 : top + h + 15} textAnchor={sideways ? 'end' : 'middle'}>{category}</text>)}
    </g>
    {marks}
    {visual.legend && names.map((name, i) => <g key={name} transform={`translate(${6 + i * (width - 12) / names.length} ${height - 8})`}>
      <rect width="8" height="8" y="-8" fill={`#${color(i)}`} />
      <text x="12">{name}</text>
    </g>)}
  </svg>;
}
