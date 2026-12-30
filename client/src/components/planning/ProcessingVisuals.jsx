import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, CircleAlert, Clock3, Files } from 'lucide-react';
import { UploadFileGlyph } from '../dashboard/lightswind/UploadPipeline.jsx';
import Button from '../ui/Button.jsx';
import useVisible from '../../hooks/useVisible.js';
import './processing.css';

export const sourceInProgress = file => ['uploaded', 'processing'].includes(file.processingStatus);

const names = {
  uploaded: 'Queued for extraction',
  processing: 'Extracting',
  processed: 'Extracted',
  failed: 'Extraction failed',
};

function SourceState({ file }) {
  const status = file.processingStatus;
  const Symbol = status === 'processed' ? Check : status === 'failed' ? CircleAlert : Clock3;
  return <span className="d4-file-state" data-status={status}>
    <Symbol size={14} aria-hidden="true" />{names[status] ?? 'Status unavailable'}
  </span>;
}

function Hub({ ready }) {
  return <div className="d4-hub" data-ready={ready || undefined}>
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 4h18l-5 5H3z" />
      <path d="M3 10h12l-5 5H3z" opacity=".72" />
      <path d="M3 16h6l-5 5H3z" opacity=".45" />
    </svg>
  </div>;
}

// Lightswind Pro Tech Stack Convergence: cubic paths to a round hub, with
// two staggered translating gradients per connection and a softer light trail.
// https://lightswind.com/components/tech-stack-convergence
function Convergence({ files, fresh, ready }) {
  const id = useId();
  const reduced = useReducedMotion();
  const [view, visible] = useVisible();
  const board = useRef(null);
  const shouldPlay = fresh && visible && !reduced && files.some(file => file.processingStatus === 'processing');
  useEffect(() => {
    const svg = board.current;
    if (shouldPlay) svg?.unpauseAnimations?.();
    else svg?.pauseAnimations?.();
  }, [shouldPlay]);

  const primary = files.length > 4 ? files.slice(0, 3) : files;
  const rest = files.slice(primary.length);
  const nodes = primary.map(file => ({
    key: file.id, status: file.processingStatus, icon: <UploadFileGlyph name={file.originalName} />,
  }));
  if (rest.length) nodes.push({
    key: 'remaining', status: rest.some(file => file.processingStatus === 'processing') ? 'processing'
      : rest.some(file => file.processingStatus === 'uploaded') ? 'uploaded'
      : rest.some(file => file.processingStatus === 'failed') ? 'failed' : 'processed',
    icon: <span className="d4-convergence-group"><Files size={18} /><small>+{rest.length}</small></span>,
  });

  const positions = nodes.map((node, i) => ({ ...node, y: nodes.length > 1 ? 39 + i * 162 / (nodes.length - 1) : 120 }));
  return <div className="d4-convergence" ref={view} aria-hidden="true">
    <svg className="d4-convergence-lines" ref={board} viewBox="0 0 600 240" preserveAspectRatio="none" fill="none">
      {positions.map(({ key, y, status }, index) => {
        const path = `M85 ${y} C248 ${y} 307 120 442 120`;
        return <g key={key} data-source-state={status}>
          <path d={path} className="d4-convergence-trace" vectorEffect="non-scaling-stroke" />
          {fresh && status === 'processing' && !reduced && [0, 1].map(pulse => {
            const beam = `${id}-${index}-${pulse}`;
            return <g key={beam}>
              <defs>
                <linearGradient id={beam} gradientUnits="userSpaceOnUse" x1="-118" x2="0" y1="0" y2="0">
                  <stop stopColor="var(--d4-signal)" stopOpacity="0" />
                  <stop offset=".72" stopColor="var(--d4-signal)" />
                  <stop offset=".97" stopColor="var(--d4-signal-head)" />
                  <stop offset="1" stopColor="var(--d4-signal)" stopOpacity="0" />
                  <animateTransform attributeName="gradientTransform" type="translate" from="85" to="560"
                    dur="3.2s" begin={`${-((index * .382 + pulse * .5) % 1) * 3.2}s`} repeatCount="indefinite" />
                </linearGradient>
              </defs>
              <path d={path} stroke={`url(#${beam})`} strokeWidth="9" opacity=".14" vectorEffect="non-scaling-stroke" />
              <path d={path} stroke={`url(#${beam})`} strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
            </g>;
          })}
        </g>;
      })}
    </svg>
    {positions.map(({ key, y, icon, status }) => <span className="d4-convergence-node" key={key}
      style={{ '--d4-node-y': `${y / 2.4}%` }} data-source-state={status}>
      {icon}{status === 'processed' && <Check className="d4-node-state" size={13} />}
      {status === 'failed' && <CircleAlert className="d4-node-state" size={13} />}
    </span>)}
    <Hub ready={ready} />
    <span className="d4-hub-caption">SlideForge</span>
  </div>;
}

export function SourceProcessing({ files, fresh = true, onRetry, retrying, onRefresh, statusError, compact = false }) {
  const heading = useId();
  const ready = files.filter(file => file.processingStatus === 'processed').length;
  const failed = files.some(file => file.processingStatus === 'failed');
  const active = files.some(sourceInProgress);
  const delayed = active && files.some(file => sourceInProgress(file) &&
    Date.now() - Date.parse(file.updatedAt || file.createdAt) >= 60_000);
  const title = statusError ? 'Source status unavailable' : active ? 'Preparing source documents'
    : failed ? 'Some sources need attention' : 'Source documents ready';
  const listed = compact ? files.filter(file => file.processingStatus === 'failed') : files;
  return <section className="d4-stage d4-extraction" data-compact={compact || undefined} aria-labelledby={heading}>
    <header className="d4-stage-header" aria-live="polite" aria-atomic="true">
      <h3 id={heading}>{title}</h3>
      <p>{statusError ? 'Check again to refresh your source status.'
        : compact && !failed ? `${ready} of ${files.length} extracted`
        : active ? 'SlideForge is extracting content from the saved files.'
        : failed ? 'Retry extraction or use other sources for your presentation.'
        : 'These files are ready to use in the presentation plan.'}</p>
      {delayed && !statusError && <p>Extraction is taking longer than usual. You can reopen the project to check these files.</p>}
    </header>
    {statusError && <div className="d4-status-error"><p>{statusError}</p>
      {onRefresh && <Button size="sm" variant="secondary" onClick={onRefresh}>Check status</Button>}</div>}
    <div className="d4-extraction-body">
      <Convergence files={files} fresh={fresh && !statusError} ready={ready === files.length} />
      {listed.length > 0 && <div className="d4-source-register">
        <h4>Source documents <span>{ready} of {files.length} extracted</span></h4>
        <ul>
          {listed.map(file => <li key={file.id}>
            <UploadFileGlyph name={file.originalName} />
            <div><strong title={file.originalName}>{file.originalName}</strong><SourceState file={file} />
              {file.processingStatus === 'failed' && file.processingError && <p>{file.processingError}</p>}
            </div>
            {file.processingStatus === 'failed' && onRetry && <Button size="sm" variant="secondary" disabled={Boolean(retrying)}
              aria-label={`Retry extraction for ${file.originalName}`} onClick={() => onRetry(file)}>
              {retrying === file.id ? 'Retrying…' : 'Retry'}</Button>}
          </li>)}
        </ul>
      </div>}
    </div>
  </section>;
}

// Lightswind AI Loading State (QuantumWave and tabular timer) with its
// documented pixel-grid treatment; Shiny Text's moving specular highlight.
// https://lightswind.com/components/ai-loading-state
// https://lightswind.com/components/shiny-text
const pixels = Array.from({ length: 81 }, (_, index) => {
  const x = index % 9 - 4;
  const y = Math.floor(index / 9) - 4;
  return { x: (x + 4) * 11 + 6, y: (y + 4) * 11 + 6, ring: Math.max(Math.abs(x), Math.abs(y)) };
});

function PixelWave({ playing }) {
  return <svg className="d4-pixel-wave" viewBox="0 0 106 106" aria-hidden="true">
    {[0, 1, 2, 3, 4].map(ring => <motion.g key={ring} fill="currentColor" initial={false}
      animate={{ opacity: playing ? [.22, .98, .32, .22] : .65 - ring * .11 }}
      transition={playing ? { duration: 2.15, delay: ring * .115, repeat: Infinity, ease: 'easeInOut' } : { duration: 0 }}>
      {pixels.filter(pixel => pixel.ring === ring).map(({ x, y }) =>
        <rect key={`${x}:${y}`} x={x} y={y} width="6" height="6" rx="1" />)}
    </motion.g>)}
  </svg>;
}

function elapsedLabel(seconds) {
  if (seconds >= 60) return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
  return `${seconds}s`;
}

export function PlanningActivity({ presentation, statusError, focused = false }) {
  const [ref, visible] = useVisible();
  const reduced = useReducedMotion();
  const [now, setNow] = useState(Date.now);
  const start = Date.parse(presentation.planVersion > 0 ? presentation.updatedAt : presentation.createdAt);
  const elapsed = Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 1000)) : null;
  const playing = visible && !reduced && !statusError;
  useEffect(() => {
    if (!visible || statusError) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [visible, statusError]);
  return <div className="d4-stage d4-planning-stage" ref={ref} data-playing={playing} data-focused={focused || undefined}>
    <div className="d4-planning-art"><PixelWave playing={playing} /></div>
    <div className="d4-planning-copy">
      <div className="d4-planning-status" role="status">
        <h2 className="d4-shiny">{statusError ? 'Planning status unavailable' : 'Planning your presentation'}</h2>
        <p>{statusError ? 'Check the status again to reconnect to the existing job.'
          : 'SlideForge is analyzing your sources and preparing the outline.'}</p>
      </div>
      {elapsed != null && !statusError && <p className="d4-elapsed"><Clock3 size={14} aria-hidden="true" />
        <span>{elapsedLabel(elapsed)} elapsed</span></p>}
      {!statusError && elapsed >= 60 && <p className="d4-slow-note">This is taking longer than usual. You can leave and reopen this presentation to check its status.</p>}
    </div>
  </div>;
}
