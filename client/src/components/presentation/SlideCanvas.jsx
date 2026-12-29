import { memo, useRef, useState } from 'react';
import { constrainPlacement, effectiveChartType } from '../../../../server/src/services/presentation/planEditing.js';
import ChartPreview from './ChartPreview.jsx';
import ResolvedElement, { resolvedCanvasItems } from './ResolvedElements.jsx';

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
  const visibleText = item.element?.fit?.lines?.join(' ') ?? (Array.isArray(item.value)
    ? item.value.join(' ') : typeof item.value === 'string' ? item.value : '');
  const key = ['step', 'metric'].includes(item.kind) ? 'keyPoints' : item.kind;
  const rect = dragged ?? item.rect;
  const style = {
    left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%`,
    ...(item.pt && { fontSize: `${item.pt / 7.2}cqw` }), textAlign: item.align,
    ...item.style,
  };
  const selectable = Boolean(name && onSelect && !item.passive);
  // Let the chart's own accessible name or the table's cell text label its control.
  const dataVisual = item.kind === 'chart' || item.kind === 'table';
  const canPlace = Boolean(selected && item.movable && onMove);

  function startPointer(event, resize) {
    if (event.button !== 0) return;
    const node = resize ? event.currentTarget.parentElement : event.currentTarget;
    const bounds = node.parentElement.getBoundingClientRect();
    drag.current = { x: event.clientX, y: event.clientY, bounds, resize, next: null };
    node.setPointerCapture(event.pointerId);
  }

  function clearDrag() {
    drag.current = null;
    setDragged(null);
  }

  return (
    <div
      className={`deck-element deck-element-${item.element ? 'resolved' : item.kind}${item.panel ? ' deck-element-panel' : ''}${item.quote ? ' deck-quote' : ''}`}
      style={style} data-selected={selected || undefined} data-movable={canPlace || undefined}
      data-element-id={item.id} aria-hidden={item.element?.role === 'decoration' || undefined}
      data-dragged={Boolean(dragged) || undefined} data-resizing={Boolean(dragged && drag.current?.resize) || undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      aria-label={selectable && !dataVisual ? (visibleText ? `${name}: ${visibleText}` : name) : undefined}
      aria-description={selectable && dataVisual ? `Edit ${name.toLowerCase()} data` : undefined}
      aria-pressed={selectable ? Boolean(selected) : undefined}
      onClick={selectable ? () => onSelect(key) : undefined}
      onKeyDown={selectable ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(key);
        }
      } : undefined}
      onPointerDown={canPlace ? (event) => startPointer(event, false) : undefined}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) + Math.abs(dy) < 4) return;
        const x = dx / start.bounds.width;
        const y = dy / start.bounds.height;
        const change = start.resize
          ? { w: Math.min(1 - item.rect.x, item.rect.w + x), h: Math.min(1 - item.rect.y, item.rect.h + y) }
          : { x: item.rect.x + x, y: item.rect.y + y };
        start.next = constrainPlacement({ ...item.rect, ...change }, item.region);
        setDragged(start.next);
      }}
      onPointerUp={() => {
        if (drag.current?.next && onMove) onMove(key, { ...drag.current.next, align: item.align });
        clearDrag();
      }}
      onPointerCancel={clearDrag}
      onLostPointerCapture={clearDrag}
    >
      {children}
      {canPlace && <span className="deck-resize-handle" aria-hidden="true" onPointerDown={(event) => {
        event.stopPropagation();
        startPointer(event, true);
      }} />}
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

export default memo(function SlideCanvas({ slide, items, theme, scene, assetState, selected, onSelect, onMove }) {
  const displayed = scene ? resolvedCanvasItems(scene) : items;
  return (
    <div className="deck-slide" style={{ ...slideColors(theme), ...(scene && { background: `#${scene.background}` }) }}
      data-resolved-layout={scene?.layout.id} aria-label={`Slide ${slide.slideNumber}: ${slide.title}`}>
      {displayed.map((item, index) => (
        <CanvasElement key={item.id ?? `${item.kind}:${index}`} item={item}
          selected={selected === item.kind || selected === 'keyPoints' && ['step', 'metric'].includes(item.kind)}
          onSelect={onSelect} onMove={onMove}>
          {item.element ? <ResolvedElement element={item.element} /> : canvasContent(item, slide, theme, assetState)}
        </CanvasElement>
      ))}
    </div>
  );
});
