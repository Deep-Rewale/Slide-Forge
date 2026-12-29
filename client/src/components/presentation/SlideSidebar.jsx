import { memo, useState } from 'react';
import Button from '../ui/Button.jsx';
import { LAYOUTS } from './editorState.js';
import { slideColors } from './SlideCanvas.jsx';

const SlideThumbnail = memo(function SlideThumbnail({ slide, theme, active, onSelect }) {
  const lines = slide.type === 'title' || slide.type === 'section'
    ? [slide.subtitle].filter(Boolean)
    : slide.keyPoints.length ? slide.keyPoints.slice(0, 2) : [slide.bodyContent || slide.subtitle].filter(Boolean);
  return (
    <button type="button" className="deck-thumbnail" aria-current={active ? 'step' : undefined}
      onClick={() => onSelect(slide.slideNumber - 1)}>
      <span className="deck-thumbnail-number">{String(slide.slideNumber).padStart(2, '0')}</span>
      <span className="deck-thumbnail-card">
        <span className={`deck-mini deck-mini-${slide.type}`} style={slideColors(theme)} aria-hidden="true">
          <strong>{slide.title}</strong>
          <i />
          {lines.map((line, index) => <em key={index}>{line}</em>)}
        </span>
        <span className="deck-thumbnail-title">{slide.title}</span>
      </span>
    </button>
  );
});

export default function SlideSidebar({ slides, selected, theme, max, disabled, onSelect, onAdd, onDuplicate, onDelete, onMove }) {
  const [layout, setLayout] = useState('blank');
  const limit = slides.length >= max;
  return (
    <aside className="deck-sidebar" aria-label="Slides">
      <div className="deck-sidebar-heading"><h2>Slides</h2><span>{slides.length}</span></div>
      <div className="deck-thumb-list" aria-label="Slide thumbnails" onKeyDown={(event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const next = { ArrowDown: selected + 1, ArrowUp: selected - 1, Home: 0, End: slides.length - 1 }[event.key];
        const index = Math.max(0, Math.min(slides.length - 1, next));
        onSelect(index);
        event.currentTarget.querySelectorAll('button')[index]?.focus();
      }}>
        {slides.map((slide) => (
          <SlideThumbnail key={slide.design?.slideId ?? slide.slideNumber} slide={slide} theme={theme} active={slide.slideNumber === selected + 1} onSelect={onSelect} />
        ))}
      </div>
      <label className="deck-mobile-select">
        <span>Go to slide</span>
        <select value={selected} onChange={(event) => onSelect(Number(event.target.value))}>
          {slides.map((slide, index) => <option key={slide.slideNumber} value={index}>{slide.slideNumber}. {slide.title}</option>)}
        </select>
      </label>
      <div className="deck-slide-actions">
        <div className="deck-add-row">
          <select aria-label="New slide layout" value={layout} onChange={(event) => setLayout(event.target.value)}>
            <option value="blank">Blank</option>
            {Object.entries(LAYOUTS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
          </select>
          <Button size="sm" variant="secondary" disabled={disabled || limit} onClick={() => onAdd(layout)}>Add</Button>
        </div>
        <div className="deck-sort-actions">
          <button type="button" disabled={disabled || selected === 0} onClick={() => onMove(-1)}>Move up</button>
          <button type="button" disabled={disabled || selected === slides.length - 1} onClick={() => onMove(1)}>Move down</button>
          <button type="button" disabled={disabled || limit} onClick={onDuplicate}>Duplicate</button>
          <button type="button" disabled={disabled || slides.length === 1} onClick={onDelete}>Delete</button>
        </div>
        {limit && <p className="deck-muted">Slide limit reached ({max}).</p>}
      </div>
    </aside>
  );
}
