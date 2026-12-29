import { PANELS } from './PropertiesPanel.jsx';
import StudioIcon from '../ui/StudioIcon.jsx';
import TabHighlight from '../ui/TabHighlight.jsx';

const zoomLevels = [50, 75, 100, 125, 150];
const tools = [
  ['content', 'edit'], ['theme', 'theme'], ['layout', 'layout'], ['notes', 'file'],
  ['sources', 'link'], ['regenerate', 'spark'], ['quality', 'quality'],
];
export const FIT = 'fit';

export function EditorToolbar({ activePanel, onPanel }) {
  return (
    <nav className="deck-command-bar" aria-label="Editor panels">
      <span className="deck-command-label" aria-hidden="true">Slide tools</span>
      <div className="deck-tool-tabs studio-segmented">
        {tools.map(([key, icon]) => (
          <button type="button" key={key} aria-pressed={activePanel === key} onClick={() => onPanel(key)}
            id={key === 'quality' ? 'deck-quality-toggle' : undefined}
            data-quality-panel={key === 'quality' ? '' : undefined}>
            {activePanel === key && <TabHighlight group="editor-panels" />}
            <StudioIcon name={icon} size={16} /> {PANELS[key]}
          </button>
        ))}
      </div>
    </nav>
  );
}

export default function BottomToolbar({ zoom, onZoom, index, count }) {
  const zoomIndex = zoomLevels.indexOf(zoom === FIT ? 100 : zoom);
  return (
    <footer className="deck-toolbar">
      <span className="deck-command-label">Presentation studio <span aria-hidden="true">/</span> 16:9</span>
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
