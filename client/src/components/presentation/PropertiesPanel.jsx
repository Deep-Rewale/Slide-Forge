import { useState } from 'react';
import Button from '../ui/Button.jsx';
import { THEMES } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import { constrainBox } from '../../../../server/src/services/presentation/planEditing.js';
import { LAYOUTS } from './editorState.js';
import { ChartEditor, TableEditor } from './VisualEditors.jsx';

export const PANELS = {
  content: 'Edit',
  theme: 'Theme',
  layout: 'Layout',
  sources: 'Sources',
  notes: 'Speaker notes',
  regenerate: 'Regenerate',
};

function TextEditor({ slide, patch, current, onPosition }) {
  return (
    <div className="deck-fields">
      <label>Slide title<input maxLength={300} value={slide.title} onChange={(event) => patch({ title: event.target.value }, 'title')} /></label>
      <label>Subtitle<input maxLength={500} value={slide.subtitle} onChange={(event) => patch({ subtitle: event.target.value }, 'subtitle')} /></label>
      <label>{slide.type === 'quote' ? 'Quote text' : 'Slide body'}
        <textarea rows={4} maxLength={4000} value={slide.bodyContent} onChange={(event) => patch({ bodyContent: event.target.value }, 'bodyContent')} /></label>
      <div className="deck-fields">
        <strong className="deck-field-title">{slide.type === 'metric' ? 'Metrics · label: value' : 'Bullet points / steps'}</strong>
        {slide.keyPoints.map((point, index) => (
          <div className="deck-inline" key={index}>
            <input aria-label={`${slide.type === 'metric' ? 'Metric' : 'Bullet point'} ${index + 1}`} maxLength={500}
              value={point} onChange={(event) => patch({ keyPoints: slide.keyPoints.map((value, slot) =>
                slot === index ? event.target.value : value) }, `point:${index}`)} />
            <button type="button" aria-label={`Remove point ${index + 1}`} onClick={() =>
              patch({ keyPoints: slide.keyPoints.filter((_, slot) => slot !== index) })}>×</button>
          </div>
        ))}
        <Button variant="secondary" size="sm" disabled={slide.keyPoints.length >= 12}
          onClick={() => patch({ keyPoints: [...slide.keyPoints, ''] })}>Add point</Button>
      </div>
      {current && <PositionControls item={current} custom={slide.textPlacement?.[current.kind]} onPosition={onPosition} />}
    </div>
  );
}

function PositionControls({ item, custom, onPosition }) {
  const position = { ...item.rect, align: item.align ?? 'left' };
  return (
    <fieldset className="deck-position">
      <legend>Selected text box</legend>
      <p className="deck-muted">Drag the selected box, use arrow keys, or set its position as a percentage of the slide.</p>
      <div className="deck-position-grid">
        {Object.entries({ x: 'X position', y: 'Y position', w: 'Width', h: 'Height' }).map(([key, label]) => (
          <label key={key}>{label} · {Math.round(position[key] * 100)}%
            <input type="range" min={0} max={100} step={1} value={Math.round(position[key] * 100)}
              aria-label={label} aria-valuetext={`${Math.round(position[key] * 100)} percent`}
              onChange={(event) => onPosition(item.kind, {
                ...constrainBox({ ...position, [key]: Number(event.target.value) / 100 }), align: position.align,
              }, `position:${item.kind}:${key}`)} />
          </label>
        ))}
      </div>
      <label>Alignment<select value={position.align} onChange={(event) => onPosition(item.kind, { ...position, align: event.target.value })}>
        <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
      </select></label>
      {custom && <Button size="sm" variant="ghost" onClick={() => onPosition(item.kind, undefined)}>Reset position</Button>}
    </fieldset>
  );
}

function ThemePanel({ theme, onTheme }) {
  return (
    <div className="deck-fields" aria-label="Presentation theme">
      {Object.values(THEMES).map((item) => (
        <button type="button" className="deck-theme-card" key={item.id} aria-pressed={theme === item.id} onClick={() => onTheme(item.id)}>
          <span className="deck-theme-swatch" style={{ background: `#${item.background}`, color: `#${item.primary}`, fontFamily: item.fontHeading }}>
            Aa<i style={{ background: `#${item.accent}` }} />
          </span>
          <strong>{item.name}</strong>
          {item.id === theme && <span className="deck-theme-active">Active</span>}
        </button>
      ))}
    </div>
  );
}

function SourcePanel({ slide, asset }) {
  return (
    <div className="deck-fields">
      <p className="deck-muted">Verified source locations attached to this slide. Locations can’t be edited here.</p>
      {!slide.sourceReferences.length && <p className="deck-muted">No citations on this slide.</p>}
      <ul className="deck-sources">
        {slide.sourceReferences.map((reference) => <li key={`${reference.fileId}:${reference.refKey}`}>
          <strong>{reference.fileName || 'Source file'}</strong><span>{reference.label || reference.refKey}</span>
        </li>)}
      </ul>
      {asset?.source && <p className="deck-muted">Visual data: {asset.source.fileName} · {asset.source.grid}</p>}
      {(slide.tableData || slide.chartData) && <p className="deck-muted">This visual has manual edits. Source locations describe its origin, not the edited values.</p>}
    </div>
  );
}

function RegeneratePanel({ onRevise, revising, message }) {
  const [instruction, setInstruction] = useState('');
  return (
    <div className="deck-fields">
      <p className="deck-muted">Send only this slide and the relevant source excerpts. Review the result here and undo it if needed.</p>
      <label>Instructions (optional)
        <textarea rows={4} maxLength={500} placeholder="Make this slide more concise." value={instruction}
          onChange={(event) => setInstruction(event.target.value)} />
      </label>
      <Button size="sm" loading={revising} onClick={() => onRevise(instruction)}>Regenerate this slide</Button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export default function PropertiesPanel({
  panel, slide, theme, patch, onTheme, onPosition, current, selected, asset, assetState, limits,
  onRevise, revising, message, disabled, onEndGroup, onClose,
}) {
  const visualFirst = selected === 'chart' || selected === 'table';
  const visualEditor = slide.type === 'chart'
    ? <div className="deck-field-section"><h3>Chart data</h3><ChartEditor slide={slide} asset={asset} patch={patch} /></div>
    : (slide.type === 'table' || slide.type === 'appendix' && (slide.tableRecommendation || slide.tableData)) &&
      <div className="deck-field-section"><h3>Table data</h3><TableEditor slide={slide} asset={asset} limits={limits} patch={patch} /></div>;
  return (
    <aside className="deck-properties" aria-labelledby="deck-panel-title">
      <div className="deck-properties-heading">
        <div><p>SLIDE {String(slide.slideNumber).padStart(2, '0')}</p><h2 id="deck-panel-title">{PANELS[panel]}</h2></div>
        <button type="button" className="deck-mobile-close" onClick={onClose}>Close panel</button>
      </div>
      <fieldset className="deck-panel-body" disabled={disabled} onBlur={onEndGroup}>
        {panel === 'content' && <>
          {visualFirst && visualEditor}
          <TextEditor slide={slide} patch={patch} current={current} onPosition={onPosition} />
          {assetState === 'loading' && <p className="deck-muted" role="status">Loading source preview…</p>}
          {assetState === 'error' && <p className="deck-muted" role="alert">Source preview could not be loaded. Select the slide again to retry.</p>}
          {!visualFirst && visualEditor}
        </>}
        {panel === 'theme' && <ThemePanel theme={theme} onTheme={onTheme} />}
        {panel === 'layout' && <div className="deck-fields">
          <label>Slide layout<select value={slide.type} onChange={(event) => patch({ type: event.target.value })}>
            {Object.entries(LAYOUTS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
          </select></label>
          <p className="deck-muted">Switching layouts keeps your content and overrides. Some layouts hide fields such as body text, charts, or tables. Switch back to show them again.</p>
        </div>}
        {panel === 'notes' && <div className="deck-fields"><label>Speaker notes
          <textarea rows={12} maxLength={4000} value={slide.speakerNotes}
            onChange={(event) => patch({ speakerNotes: event.target.value }, 'speakerNotes')} />
        </label><p className="deck-muted">Included on the PowerPoint notes page and hidden from the slide canvas.</p></div>}
        {panel === 'sources' && <SourcePanel slide={slide} asset={slide.chartData ?? slide.tableData ?? asset} />}
      </fieldset>
      {panel === 'regenerate' && <div className="deck-panel-body">
        <RegeneratePanel key={slide.slideNumber} onRevise={onRevise} revising={revising || disabled} message={message} />
      </div>}
    </aside>
  );
}
