import { useEffect, useRef } from 'react';
import { ActionMenu } from '../dashboard/Controls.jsx';
import Button from '../ui/Button.jsx';
import Spinner from '../ui/Spinner.jsx';
import StudioIcon from '../ui/StudioIcon.jsx';
import formatBytes from '../../utils/formatBytes.js';
import { labelFor, kindOf } from '../../utils/fileKind.js';
import { statusMeta } from '../../utils/fileStatus.js';

export default function FileRow({ file, pendingDeleteId, deleting, selected, onInspect, onRetry, onDelete }) {
  const kind = kindOf(file.originalName);
  const status = statusMeta(file.processingStatus);
  const confirming = pendingDeleteId === file.id;
  const actions = useRef(null);
  const cancel = useRef(null);

  useEffect(() => {
    if (confirming) cancel.current?.focus();
  }, [confirming]);

  return (
    <li className="source-file-row" data-selected={selected}>
      <div className="source-file-identity">
        <span className="source-file-kind" aria-hidden="true">{kind || 'file'}</span>
        <div className="min-w-0">
          <p className="source-file-name" title={file.originalName}>{file.originalName}</p>
          <div className="source-file-status">
            <span>{labelFor(kind)} · {formatBytes(file.size)}</span>
            <span aria-live="polite" className="inline-flex items-center gap-1" data-status={file.processingStatus}>
              {status.busy && <Spinner size="sm" />}
              {file.processingStatus === 'processed' && <StudioIcon name="check" size={12} />}
              {status.label}{status.busy ? '…' : ''}
            </span>
          </div>
        </div>
      </div>
      <div className="source-file-actions" ref={actions}>
        {file.processingStatus === 'processed' && (
          <Button size="sm" variant="secondary" aria-pressed={selected} onClick={event => onInspect(file, event.currentTarget)}>Inspect</Button>
        )}
        {file.processingStatus === 'failed' && (
          <Button size="sm" variant="secondary" onClick={() => onRetry(file)}>Retry</Button>
        )}
        <ActionMenu name={file.originalName} actions={[
          { label: 'Delete file', icon: 'trash', danger: true, run: () => { if (!deleting) onDelete(file); } },
        ]} />
      </div>
      {confirming && <div className="source-file-confirm">
        <p>Delete this source file?</p>
        <Button ref={cancel} size="sm" variant="ghost" disabled={deleting} onClick={() => {
          onDelete(null);
          actions.current.querySelector('[aria-haspopup="menu"]')?.focus();
        }}>Cancel</Button>
        <Button size="sm" variant="danger" loading={deleting} onClick={() => onDelete(file)}>Delete file</Button>
      </div>}
      {file.processingStatus === 'failed' && file.processingError && (
        <p className="col-span-full text-xs leading-relaxed text-danger-text">{file.processingError}</p>
      )}
    </li>
  );
}
