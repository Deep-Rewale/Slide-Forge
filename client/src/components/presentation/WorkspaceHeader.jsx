import { Link } from 'react-router-dom';
import Button from '../ui/Button.jsx';
import StudioIcon from '../ui/StudioIcon.jsx';
import Appearance from '../ui/Appearance.jsx';

export default function WorkspaceHeader({
  project, title, dirty, saveState, savingDisabled, exporting, exportAvailable, exportStale, feedback,
  onSave, onExport, onUndo, onRedo, canUndo, canRedo, onTitle, onTitleBlur, onFeedback, onVersions, onExportReview,
}) {
  const status = saveState.pending ? 'Saving…' : saveState.failed ? 'Save failed' : dirty ? 'Unsaved changes' : 'Saved';
  const exportLabel = exporting ? 'Exporting…' : exportAvailable ? 'Download PPTX' : exportStale ? 'Regenerate PowerPoint' : 'Export PowerPoint';
  return (
    <header className="deck-header" data-exporting={exporting}>
      <div className="deck-breadcrumb">
        <Link to={`/projects/${project}`} aria-label="Back to project" title="Back to project" className="deck-back">
          <StudioIcon name="back" />
        </Link>
        <div className="deck-title-region">
          <span>SlideForge / Editor</span>
          <input aria-label="Presentation title" value={title} maxLength={200}
            disabled={savingDisabled} onChange={(event) => onTitle(event.target.value)} onBlur={onTitleBlur} />
        </div>
        <Appearance />
      </div>
      <div className="deck-header-actions">
        <span className="deck-save-status" role="status" data-dirty={dirty} data-failed={Boolean(saveState.failed)}>
          <i aria-hidden="true" />{status}
        </span>
        <div className="deck-history">
          <button type="button" className="motion-press" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" disabled={!canUndo} onClick={onUndo}>
            <StudioIcon name="undo" size={17} />
          </button>
          <button type="button" className="motion-press" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!canRedo} onClick={onRedo}>
            <StudioIcon name="redo" size={17} />
          </button>
        </div>
        <Button variant="secondary" size="sm" disabled={savingDisabled || !dirty} loading={saveState.pending} onClick={onSave}>
          {saveState.failed ? 'Retry save' : 'Save'}
        </Button>
        <button type="button" className="deck-share" onClick={onVersions}>Version history</button>
        <button type="button" className="deck-share" onClick={onExportReview}>Export details</button>
        <button type="button" className="deck-share" onClick={async () => {
          try {
            await navigator.clipboard.writeText(window.location.href);
            onFeedback('Private workspace link copied.');
          } catch {
            onFeedback('Copy this page’s address to share the private workspace link.', 'link');
          }
        }}>Copy link</button>
        <Button className="deck-export" size="sm" loading={exporting} disabled={savingDisabled} onClick={onExport} aria-label={exportLabel}>
          {!exporting && <StudioIcon name="export" size={16} />}
          <span className="deck-export-wide">{exportLabel}</span>
          <span className="deck-export-compact" aria-hidden="true">{exporting ? 'Exporting…' : exportAvailable ? 'Download' : 'Export'}</span>
        </Button>
      </div>
      <div className="deck-action-feedback" role="status" aria-atomic="true">
        {feedback && <span key={feedback.label} className="motion-status">
          <StudioIcon name={feedback.icon ?? 'check'} size={15} /> {feedback.label}
        </span>}
      </div>
    </header>
  );
}
