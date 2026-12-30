import { useId, useRef } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { File, FileImage, FileSpreadsheet, FileText, Presentation, RotateCcw } from 'lucide-react';
import formatBytes from '../../../utils/formatBytes.js';
import { kindOf } from '../../../utils/fileKind.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import { IconButton } from '../Controls.jsx';

// Lightswind Pro: animated-upload02 (keyed ingestion rows and batch summary),
// animated-upload01 (leading-edge progress beam), and the Progress primitive.
// https://lightswind.com/blocks/upload/animated-upload02
// https://lightswind.com/blocks/upload/animated-upload01
// https://lightswind.com/components/progress

const statuses = {
  selected: 'Ready to upload',
  uploading: 'Uploading',
  confirming: 'Waiting for confirmation',
  saved: 'Uploaded',
  failed: 'Upload failed',
  canceled: 'Canceled',
  unconfirmed: 'Check project files',
};
const icons = {
  pdf: [FileText, 'pdf'],
  docx: [FileText, 'document'],
  txt: [FileText, 'text'],
  csv: [FileSpreadsheet, 'sheet'],
  xlsx: [FileSpreadsheet, 'sheet'],
  pptx: [Presentation, 'slides'],
  png: [FileImage, 'image'],
  jpg: [FileImage, 'image'],
  jpeg: [FileImage, 'image'],
  webp: [FileImage, 'image'],
};
const rowTransition = { duration: .24, ease: [.2, .75, .25, 1] };
const percent = value => Math.floor(value * 100);

export function UploadFileGlyph({ name }) {
  const kind = kindOf(name);
  const [Glyph, tone] = icons[kind] || [File, 'text'];
  return <span className="d3-file-glyph" data-kind={tone} aria-hidden="true">
    <Glyph size={17} strokeWidth={1.65} />
  </span>;
}

function Progress({ name, value, done }) {
  // Move the fill without resizing the track.
  return <div className="d3-progress" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={value == null ? undefined : percent(value)} data-indeterminate={value == null || undefined}
    data-done={done || undefined}>
    <div className="d3-progress-fill" style={value == null ? undefined : { transform: `translateX(${(value - 1) * 100}%)` }} />
  </div>;
}

function FileBeam({ row }) {
  const { name, progress, status } = row;
  const active = status === 'uploading' || status === 'confirming';
  const saved = status === 'saved';
  const unknown = active && progress == null;
  const value = saved ? 1 : active && !unknown ? progress : 0;

  // The light head sits outside the clipping mask, but follows the exact same
  // transform as the fill. The sweep changes light inside the beam, not its length.
  return <div className="d3-file-beam" data-mode={saved ? 'saved' : unknown ? 'indeterminate' : active ? 'active' : 'idle'}
    style={{ '--d3-beam-offset': `${(value - 1) * 100}%` }}
    role={active || saved ? 'progressbar' : undefined} aria-hidden={active || saved ? undefined : true}
    aria-label={active || saved ? `Upload progress for ${name}` : undefined}
    aria-valuenow={(active || saved) && !unknown ? percent(value) : undefined}
    aria-valuetext={status === 'confirming' ? 'File sent. Waiting for server confirmation.' : undefined}>
    <span className="d3-beam-rail">
      <span className="d3-beam-fill"><span className="d3-beam-sweep" /></span>
    </span>
    {(unknown || (active && value > 0) || saved) && <span className="d3-beam-light" aria-hidden="true">
      <span className="d3-beam-carriage">
        <span className="d3-beam-head" />
      </span>
    </span>}
  </div>;
}

export default function UploadPipeline({ queue, picker, limit, projectSlots, onRetry, compact = false, idle = false, busy = false }) {
  const id = useId();
  const reduced = useReducedMotion();
  const heading = useRef(null);
  const panel = useRef(null);
  const { rows, running } = queue;
  const active = rows.find(row => row.status === 'uploading' || row.status === 'confirming');
  const saved = rows.filter(row => row.status === 'saved').length;
  const attempted = rows.some(row => row.status !== 'selected');
  const totalBytes = rows.reduce((sum, row) => sum + row.size, 0);
  const sent = rows.reduce((sum, row) => sum + row.size * (row.progress || 0), 0);
  const batch = active?.progress === null ? null : totalBytes ? sent / totalBytes : 0;

  return <section ref={panel} className={idle ? undefined : 'd3-pipeline'} aria-labelledby={idle ? undefined : id}
    data-compact={compact || undefined}>
    {!idle && <div className="d3-section-heading">
      <h3 id={id} ref={heading} tabIndex={-1}>{compact ? 'Upload queue' : 'Add files'}</h3>
      <span>{queue.remaining}/{limit} in queue</span>
    </div>}
    {picker}
    {!idle && projectSlots != null && <p className="d3-hint">{projectSlots} {projectSlots === 1 ? 'space' : 'spaces'} left in this project</p>}
    {!idle && queue.error && <Alert tone="error">{queue.error}</Alert>}
    {!!rows.length && <div className="d3-batch">
      <div className="d3-batch-status">
        <span role="status">{active ? active.status === 'confirming' ? 'Confirming upload' : 'Uploading files'
          : running ? 'Preparing upload' : attempted ? `${saved} of ${rows.length} uploaded` : `${rows.length} ready to review`}</span>
        <span>{running ? batch == null ? 'In progress' : `${percent(batch)}%`
          : saved === rows.length ? '100%' : attempted ? 'Incomplete' : 'Not started'}</span>
      </div>
      <Progress name="Overall upload progress" value={batch} done={saved === rows.length} />
    </div>}
    <LayoutGroup id={id}>
      <ul className="d3-transfer-list" aria-label="Selected files">
        <AnimatePresence initial={false} mode={reduced ? 'sync' : 'popLayout'}>
          {rows.map(row => {
            const uploaded = row.status === 'saved';
            const busyRow = row.status === 'uploading' || row.status === 'confirming';
            const retryable = row.status === 'failed' || row.status === 'canceled';
            return <motion.li key={row.id} layout={reduced ? false : 'position'}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: .95 }}
              transition={rowTransition} data-state={row.status}>
              <UploadFileGlyph name={row.name} />
              <div className="d3-transfer-file">
                <strong title={row.name}>{row.name}</strong>
                <div className="d3-file-meta">
                  <span>{formatBytes(row.size)}</span>
                  <span>{statuses[row.status]}</span>
                </div>
              </div>
              <div className="d3-transfer-actions">
                {busyRow && row.progress != null && <span className="d3-number">{percent(row.progress)}%</span>}
                {uploaded && <motion.span className="d3-upload-check" aria-hidden="true"
                  initial={reduced ? false : { opacity: .55, scale: .8 }} animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: .26, ease: rowTransition.ease }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                    strokeLinecap="round" strokeLinejoin="round">
                    <motion.path d="m5 12 4 4L19 6" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: .34, ease: rowTransition.ease }} />
                  </svg>
                </motion.span>}
                {retryable && <Button variant="ghost" size="sm" aria-label={`Retry ${row.name}`} disabled={running || busy}
                  onClick={() => onRetry(row.id)}><RotateCcw size={14} aria-hidden="true" />Retry</Button>}
                {!uploaded && !running && <IconButton icon="close" label={`Remove ${row.name}`} onClick={() => {
                  queue.remove(row.id);
                  requestAnimationFrame(() => {
                    (heading.current || panel.current?.querySelector('[role="button"]'))?.focus({ preventScroll: true });
                  });
                }} />}
              </div>
              <FileBeam row={row} />
              {row.message && <p className="d3-transfer-message" role={row.status === 'failed' || row.status === 'unconfirmed' ? 'alert' : undefined}>{row.message}</p>}
            </motion.li>;
          })}
        </AnimatePresence>
      </ul>
    </LayoutGroup>
  </section>;
}
