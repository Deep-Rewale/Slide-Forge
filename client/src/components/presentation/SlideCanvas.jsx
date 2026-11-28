import { memo, useRef, useState } from 'react';
import { constrainBox, effectiveChartType } from '../../../../server/src/services/presentation/planEditing.js';
import ChartPreview from './ChartPreview.jsx';

const LABELS = {
  title: 'Slide title', subtitle: 'Slide subtitle', bodyContent: 'Slide body',
  keyPoints: 'Bullet points', step: 'Step text', metric: 'Metric values and labels',
  chart: 'Chart', table: 'Table', image: 'Source image', footer: 'Source references',
};

export function slideColors(theme) {
  return {
    '--deck-bg': `#${theme.background}`, '--deck-ink': `#${theme.text}`,
    '--deck-primary': `#${theme.primary}`, '--deck-accent': `#${theme.accent}`,
    '--deck-muted': `#${theme.mutedText}`, '--deck-secondary': `#${theme.secondary}`,
    '--deck-heading': theme.fontHeading, '--deck-body': theme.fontBody,
  };
}

function CanvasElement({ item, selected, onSelect, onMove, children }) {
  const [dragged, setDragged] = useState(null);
  const drag = useRef(null);
  const name = LABELS[item.kind];
  const key = ['step', 'metric'].includes(item.kind) ? 'keyPoints' : item.kind;
  const rect = dragged ?? item.rect;
  const style = {
    left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%`,
    ...(item.pt && { fontSize: `${item.pt / 7.2}cqw` }), textAlign: item.align,
  };
  const selectable = Boolean(name && onSelect);

  return (
    <div
      className={`deck-element deck-element-${item.kind}${item.panel ? ' deck-element-panel' : ''}${item.quote ? ' deck-quote' : ''}`}
      style={style} data-selected={selected || undefined} data-movable={selected && item.movable || undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      aria-label={selectable ? name : undefined} aria-pressed={selectable ? Boolean(selected) : undefined}
      onClick={selectable ? () => onSelect(key) : undefined}
      onKeyDown={selectable ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(key);
        }
      } : undefined}
      onPointerDown={selected && item.movable && onMove ? (event) => {
        if (event.button !== 0) return;
        const bounds = event.currentTarget.parentElement.getBoundingClientRect();
        drag.current = { x: event.clientX, y: event.clientY, bounds };
        event.currentTarget.setPointerCapture(event.pointerId);
      } : undefined}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) + Math.abs(dy) < 4) return;
        setDragged(constrainBox({
          ...item.rect, x: item.rect.x + dx / start.bounds.width, y: item.rect.y + dy / start.bounds.height,
        }));
      }}
      onPointerUp={() => {
        if (drag.current && dragged) onMove(key, { ...dragged, align: item.align });
        drag.current = null;
        setDragged(null);
      }}
      onPointerCancel={() => { drag.current = null; setDragged(null); }}
    >
      {children}
    </div>
  );
}

function PreviewTable({ data }) {
  return (
    <table className="deck-slide-table">
      <thead><tr>{data.header.map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead>
      <tbody>{data.rows.slice(0, 12).map((row, index) => (
        <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>
      ))}</tbody>
    </table>
  );
}

function canvasContent(item, slide, theme, assetState) {
  const { kind, value } = item;
  if (kind === 'chart') {
    if (assetState === 'loading') return <span className="deck-slide-placeholder">Loading chart data…</span>;
    return <ChartPreview data={value} type={effectiveChartType(slide)} theme={theme} />;
  }
  if (kind === 'table') return <PreviewTable data={value} />;
  if (kind === 'image' && value?.data) {
    return <img src={`data:${value.contentType};base64,${value.data}`} alt={value.fileName} draggable={false} />;
  }
  if (Array.isArray(value)) {
    const List = item.ordered ? 'ol' : 'ul';
    return <List>{value.map((point, index) => <li key={index}>{point}</li>)}</List>;
  }
  if (kind === 'metric' && typeof value === 'string') {
    const [label, ...parts] = value.split(':');
    return parts.length ? <><strong>{parts.join(':').trim()}</strong><small>{label}</small></> : value;
  }
  return value;
}

export default memo(function SlideCanvas({ slide, items, theme, assetState, selected, onSelect, onMove }) {
  return (
    <div className="deck-slide" style={slideColors(theme)} aria-label={`Slide ${slide.slideNumber}: ${slide.title}`}>
      {items.map((item, index) => (
        <CanvasElement key={`${item.kind}:${index}`} item={item}
          selected={selected === item.kind || selected === 'keyPoints' && ['step', 'metric'].includes(item.kind)}
          onSelect={onSelect} onMove={onMove}>
          {canvasContent(item, slide, theme, assetState)}
        </CanvasElement>
      ))}
    </div>
  );
});
