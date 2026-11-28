import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../ui/Button.jsx';

export default function WorkspaceHeader({
  project, title, dirty, saveState, savingDisabled, exporting, exportAvailable, exportStale,
  onSave, onExport, onUndo, onRedo, canUndo, canRedo, onTitle, onTitleBlur,
}) {
  const [linkMessage, setLinkMessage] = useState('');
  const status = saveState.pending ? 'Saving…' : saveState.failed ? 'Save failed' : dirty ? 'Unsaved changes' : 'Saved';
  return (
    <header className="deck-header">
      <div className="deck-breadcrumb">
        <Link to={`/projects/${project}`} aria-label="Back to project" className="deck-back">←</Link>
        <div className="deck-title-region">
          <span>SLIDEFORGE / WORKSPACE</span>
          <input aria-label="Presentation title" value={title} maxLength={200}
            disabled={savingDisabled} onChange={(event) => onTitle(event.target.value)} onBlur={onTitleBlur} />
        </div>
      </div>
      <div className="deck-header-actions">
        <span className="deck-save-status" role="status" data-dirty={dirty}>{status}</span>
        <div className="deck-history">
          <button type="button" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" disabled={!canUndo} onClick={onUndo}>↶</button>
          <button type="button" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!canRedo} onClick={onRedo}>↷</button>
        </div>
        <Button variant="secondary" size="sm" disabled={savingDisabled || !dirty} loading={saveState.pending} onClick={onSave}>
          {saveState.failed ? 'Retry save' : 'Save'}
        </Button>
        <Button size="sm" loading={exporting} disabled={savingDisabled} onClick={onExport}>
          {exporting ? 'Exporting…' : exportAvailable ? 'Download PPTX' : exportStale ? 'Regenerate PowerPoint' : 'Export PowerPoint'}
        </Button>
        <button type="button" className="deck-share" onClick={async () => {
          try {
            await navigator.clipboard.writeText(window.location.href);
            setLinkMessage('Private workspace link copied.');
          } catch {
            setLinkMessage('Copy this page’s address to share the private workspace link.');
          }
        }}>Copy link</button>
        {linkMessage && <span className="deck-link-message" role="status">{linkMessage}</span>}
      </div>
    </header>
  );
}
