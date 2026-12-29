import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Spinner from '../ui/Spinner.jsx';
import formatBytes from '../../utils/formatBytes.js';
import { labelFor, kindOf } from '../../utils/fileKind.js';
import { statusMeta } from '../../utils/fileStatus.js';

function StatusIndicator({ file }) {
  const meta = statusMeta(file.processingStatus);

  if (meta.busy) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ember-700">
        <Spinner size="sm" />
        {meta.label}…
      </span>
    );
  }

  if (file.processingStatus === 'processed') {
    return (
      <Badge tone="success">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-3 w-3">
          <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {meta.label}
      </Badge>
    );
  }

  if (file.processingStatus === 'failed') {
    return <Badge tone="error">{meta.label}</Badge>;
  }

  return <Badge tone="neutral">{meta.label}</Badge>;
}

/**
 * One row in the project file list:
 *   sales.xlsx
 *   Excel • 2.4 MB                        ✓ Processed   [Inspect] [Delete]
 */
export default function FileRow({
  file,
  pendingDeleteId,
  deleting,
  selected,
  onInspect,
  onRetry,
  onDelete,
}) {
  const kind = kindOf(file.originalName);
  const confirming = pendingDeleteId === file.id;

  return (
    <li className="studio-source-row" data-selected={selected}>
      {/* Identity */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="studio-file-glyph uppercase">
          {kind === 'jpeg' ? 'img' : kind}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-950" title={file.originalName}>
            {file.originalName}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">
            {labelFor(kind)} • {formatBytes(file.size)}
          </p>
        </div>
      </div>

      {/* Status */}
      <div className="studio-source-status" aria-live="polite">
        <span key={file.processingStatus} className="motion-status inline-flex"><StatusIndicator file={file} /></span>
      </div>

      {/* Actions */}
      <div className="studio-source-actions">
        {file.processingStatus === 'processed' ? (
          <Button size="sm" variant="secondary" onClick={(event) => onInspect(file, event.currentTarget)}>
            Inspect
          </Button>
        ) : null}
        {file.processingStatus === 'failed' ? (
          <Button size="sm" variant="secondary" onClick={() => onRetry(file)}>
            Retry
          </Button>
        ) : null}
        {confirming ? (
          <>
            <Button size="sm" variant="danger" loading={deleting} onClick={() => onDelete(file)}>
              {deleting ? 'Deleting…' : 'Confirm'}
            </Button>
            <button
              type="button"
              onClick={() => onDelete(null)}
              className="text-xs font-medium text-ink-400 hover:text-ink-700"
            >
              Cancel
            </button>
          </>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => onDelete(file)}>
            Delete
          </Button>
        )}
      </div>

      {/* Failure detail — the server message is already user-safe. */}
      {file.processingStatus === 'failed' && file.processingError ? (
        <p className="col-span-full text-xs leading-relaxed text-danger-text">{file.processingError}</p>
      ) : null}
    </li>
  );
}
