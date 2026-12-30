import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Icon } from '../dashboard/Controls.jsx';
import { buttonClasses } from '../ui/Button.jsx';
import { download } from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';

function Morph({ text, reduced }) {
  const seen = new Map();
  if (reduced) return text;
  return <span className="sf-download-text"><AnimatePresence mode="popLayout" initial={false}>
    {Array.from(text, character => {
      const occurrence = (seen.get(character) ?? 0) + 1;
      seen.set(character, occurrence);
      return <motion.span key={`${character}-${occurrence}`} layout="position"
        initial={{ opacity: 0, y: '.35em' }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: '-.35em' }}
        transition={{ type: 'spring', stiffness: 420, damping: 30, mass: .6 }}>{character}</motion.span>;
    })}
  </AnimatePresence></span>;
}

// Lightswind Pro Download Button: left-origin fill, rolling characters and
// drawn check. The fill follows the response bytes; the check marks browser handoff.
export default function PowerPointDownload({ record, disabled, onUnavailable }) {
  const reduced = Boolean(useReducedMotion());
  const [phase, setPhase] = useState('idle');
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const busy = useRef(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const loading = phase === 'loading';
  const started = phase === 'started';
  const label = loading ? 'Receiving file…' : started ? 'Download started' : 'Download PowerPoint';

  async function start() {
    if (disabled || busy.current) return;
    busy.current = true;
    clearTimeout(timer.current);
    setProgress(null);
    setPhase('loading');
    setError(null);
    try {
      await download(record.id, record.planVersion, record.generation.artifact?.jobId, ({ loaded, total }) => {
        if (Number.isFinite(total) && total > 0) setProgress(Math.min(1, loaded / total));
      });
      setPhase('started');
      timer.current = setTimeout(() => setPhase('idle'), 2400);
    } catch (failure) {
      setPhase('idle');
      setError(failure.message);
      if ([404, 409, 503].includes(failure.status)) onUnavailable();
    } finally {
      busy.current = false;
    }
  }

  return <>
    <motion.button type="button" className={buttonClasses({ className: 'sf-download-button' })}
      onClick={start} disabled={disabled} aria-label={label} aria-disabled={loading || undefined} aria-busy={loading}
      whileTap={reduced || loading || disabled ? undefined : { scale: .985 }}
      transition={{ type: 'spring', stiffness: 500, damping: 32 }}>
      <motion.span className="sf-download-fill" aria-hidden="true" initial={false}
        animate={{ scaleX: loading ? progress ?? 0 : 0, opacity: loading ? 1 : 0 }}
        transition={{ duration: reduced ? 0 : .12, ease: 'linear' }} />
      {started ? <motion.svg viewBox="0 0 24 24" width="18" height="18" fill="none"
        stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        initial={reduced ? false : { scale: .5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <motion.path d="m5 12.5 4.5 4.5L19 7.5" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
          transition={{ duration: reduced ? 0 : .3 }} />
      </motion.svg> : <Icon name="export" />}
      <span aria-hidden="true"><Morph text={label} reduced={reduced} /></span>
      {loading && progress != null && <span className="sf-download-percent" aria-hidden="true">{Math.round(progress * 100)}%</span>}
    </motion.button>
    <p className="sr-only" role="status">{started ? 'PowerPoint download started.' : ''}</p>
    {error && <Alert tone="error" title="Could not download PowerPoint">{error}</Alert>}
  </>;
}
