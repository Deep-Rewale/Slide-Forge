import { PANELS } from './PropertiesPanel.jsx';

const zoomLevels = [50, 75, 100, 125, 150];
export const FIT = 'fit';

export default function BottomToolbar({ panel, onPanel, zoom, onZoom, index, count }) {
  const zoomIndex = zoomLevels.indexOf(zoom === FIT ? 100 : zoom);
  return (
    <footer className="deck-toolbar">
      <div className="deck-tool-tabs" aria-label="Editor panels">
        {['content', 'theme', 'layout', 'notes', 'sources', 'regenerate'].map((key) => (
          <button type="button" key={key} aria-pressed={panel === key} onClick={() => onPanel(key)}>{PANELS[key]}</button>
        ))}
      </div>
      <div className="deck-zoom">
        <span>Slide {index + 1} / {count}</span>
        <button type="button" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => onZoom(zoomLevels[zoomIndex - 1])}>−</button>
        <select aria-label="Zoom" value={zoom} onChange={(event) => onZoom(event.target.value === FIT ? FIT : Number(event.target.value))}>
          <option value={FIT}>Fit</option>
          {zoomLevels.map((level) => <option key={level} value={level}>{level}%</option>)}
        </select>
        <button type="button" aria-label="Zoom in" disabled={zoomIndex === zoomLevels.length - 1} onClick={() => onZoom(zoomLevels[zoomIndex + 1])}>+</button>
      </div>
    </footer>
  );
}
