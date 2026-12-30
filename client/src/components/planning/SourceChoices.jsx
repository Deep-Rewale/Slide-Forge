import formatBytes from '../../utils/formatBytes.js';
import { statusMeta } from '../../utils/fileStatus.js';
import { UploadFileGlyph } from '../dashboard/lightswind/UploadPipeline.jsx';

export function toggleSource(ids, id, max) {
  const next = new Set(ids);
  if (next.has(id)) next.delete(id);
  else if (next.size < max) next.add(id);
  return next;
}

export default function SourceChoices({ files, selected, onToggle, max, disabled, compact = false }) {
  return <fieldset className="d3-source-choices" disabled={disabled} data-compact={compact || undefined}>
    <legend>Source documents <span>{selected.size}/{max} selected</span></legend>
    {files.length ? <ul aria-label="Project files" className="d3-source-options">
      {files.map(file => {
        const checked = selected.has(file.id);
        const available = file.processingStatus === 'processed';
        const status = statusMeta(file.processingStatus);
        return <li key={file.id} data-status={file.processingStatus}>
          <label className="d3-source-option">
            <input type="checkbox" checked={checked}
              disabled={!checked && (!available || selected.size >= max)}
              aria-label={file.originalName} onChange={() => onToggle(file.id)} />
            <UploadFileGlyph name={file.originalName} />
            <span className="d3-option-name">
              <strong title={file.originalName}>{file.originalName}</strong>
              <small>{formatBytes(file.size)}</small>
            </span>
            <span className="d3-option-status">{status.label}</span>
            {file.processingStatus === 'failed' && file.processingError &&
              <span className="d3-option-error">{file.processingError}</span>}
          </label>
        </li>;
      })}
    </ul> : <p className="d3-hint">No project files yet.</p>}
  </fieldset>;
}
