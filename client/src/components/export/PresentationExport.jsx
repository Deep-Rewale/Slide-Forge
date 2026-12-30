import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { resolveTheme } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import useDocumentTitle from '../../hooks/useDocumentTitle.js';
import formatBytes from '../../utils/formatBytes.js';
import { Icon } from '../dashboard/Controls.jsx';
import Alert from '../ui/Alert.jsx';
import Button, { ButtonLink } from '../ui/Button.jsx';
import ReviewSources from '../planning/ReviewSources.jsx';
import ExportMilestones from './ExportMilestones.jsx';
import ExportSlideStack from './ExportSlideStack.jsx';
import ExportQuality from './ExportQuality.jsx';
import PowerPointDownload from './PowerPointDownload.jsx';
import './presentationExport.css';

const ExportThemeNames = lazy(() => import('./ExportThemeNames.jsx'));

function ExportClock({ queuedAt, processing }) {
  const [observed] = useState(Date.now);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let interval;
    const refresh = () => {
      clearInterval(interval);
      if (document.hidden) return;
      setNow(Date.now());
      interval = setInterval(() => setNow(Date.now()), 1000);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const queued = Date.parse(queuedAt);
  const known = Number.isFinite(queued);
  const seconds = Math.max(0, Math.floor((now - (known ? queued : observed)) / 1000));
  const minutes = Math.floor(seconds / 60);
  return <div className="sf-export-clock">
    <p><time dateTime={`PT${seconds}S`}>{minutes}:{String(seconds % 60).padStart(2, '0')}</time>
      <span>{known ? 'Elapsed' : 'Since opening status'}</span></p>
    {processing && <span className="sf-export-activity" aria-hidden="true"><span /></span>}
  </div>;
}

function ReadyMark({ animate, reduced }) {
  return <motion.svg className="sf-export-ready-mark" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    initial={animate && !reduced ? { scale: .55, opacity: 0 } : false}
    animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 19 }}>
    <circle cx="12" cy="12" r="9" />
    <motion.path d="m8 12 2.5 2.5 5.5-5.5" initial={animate && !reduced ? { pathLength: 0 } : false}
      animate={{ pathLength: 1 }} transition={{ duration: reduced ? 0 : .36 }} />
  </motion.svg>;
}

function Warnings({ entries }) {
  if (!entries?.length) return null;
  return <details className="sf-export-warnings">
    <summary>{entries.length} renderer {entries.length === 1 ? 'warning' : 'warnings'}</summary>
    <ul>{entries.map(({ slideNumber, code, message }, index) => <li key={`${code}:${index}`}>
      {slideNumber ? `Slide ${slideNumber}: ` : ''}{message}
    </li>)}</ul>
  </details>;
}

export default function PresentationExport({ job, initialSlide, onSlideChange }) {
  const { record, active } = job;
  const heading = useRef(null);
  const statusHeading = useRef(null);
  const wasActive = useRef(active);
  const reduced = Boolean(useReducedMotion());
  const generation = record.generation;
  const ready = !generation.stale && generation.hasFile && record.status === 'generated';
  const failed = !active && generation.state === 'failed';
  const queued = active && generation.state === 'queued';
  const processing = active && !queued && !job.readError && !job.confirmationNeeded;
  const checking = job.confirmationNeeded || job.checking;
  const editor = `/presentations/${record.id}`;
  const project = `/projects/${record.project}`;
  const locationState = { projectId: record.project };
  const visualStyle = ready ? generation.theme || record.visualStyle : record.visualStyle;
  const standardTheme = resolveTheme(visualStyle).name;
  const slides = record.plan?.slides ?? [];
  const hasPinnedThemes = slides.some(slide => slide.design?.theme?.id);
  const slideCount = (ready ? generation.meta?.validation?.slideCount : null) ?? record.plan?.slides?.length ?? record.slideCount;
  const size = ready && generation.fileSize > 0 ? formatBytes(generation.fileSize) : '';
  const statusTitle = ready ? 'Your presentation is ready.' : active ? (queued ? 'Export queued' : 'Rendering PowerPoint') :
    failed ? 'Generation failed' : 'Review before generating';
  const detail = ready ? 'The editable PowerPoint is available to download.' :
    active ? (queued ? 'Waiting for a renderer. You can leave and reopen this page.' :
      'SlideForge is building the editable PowerPoint. You can leave and reopen this page.') :
    failed ? 'The saved slides are still available.' :
    generation.stale ? 'The previous export is outdated. Generate the current revision.' :
      'Check the saved slides, theme, and sources before exporting.';
  useDocumentTitle(`${record.title} · PowerPoint`);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (wasActive.current !== active && !document.hidden && document.activeElement === document.body) {
      statusHeading.current?.focus({ preventScroll: true });
    }
    if (active) wasActive.current = true;
  }, [active]);
  const finishing = ready && wasActive.current;

  return <div className="sf-export" data-state={ready ? 'ready' : active ? (queued ? 'queued' : 'rendering') : failed ? 'failed' : 'review'}>
    <header className="sf-export-header">
      <div>
        <nav className="sf-export-breadcrumb" aria-label="Presentation workspace">
          <Link to={`${editor}?view=outline`} state={locationState}>Outline</Link>
          <Icon name="chevron" size={14} />
          <span aria-current="page">Presentation export</span>
        </nav>
        <h1 ref={heading} tabIndex={-1}>{record.title}</h1>
      </div>
      <ExportMilestones step={ready ? 2 : active || failed ? 1 : 0} />
    </header>

    <div className="sf-export-layout">
      <ExportSlideStack key={record.planVersion} deck={{ ...record, visualStyle }} active={active}
        rendering={processing} initialSlide={initialSlide} onSlideChange={onSlideChange} />
      <aside className="sf-export-sidebar" aria-label="Export details">
        <section className="sf-export-summary" aria-labelledby="powerpoint-status">
          <div className="sf-export-status" role="status">
            <h2 id="powerpoint-status" ref={statusHeading} tabIndex={-1}>
              {ready && <ReadyMark animate={finishing} reduced={reduced} />}
              <span className={finishing ? 'motion-enter' : undefined}>{statusTitle}</span>
            </h2>
            <p>{job.readError ? 'The last reported status is shown here.' :
              job.confirmationNeeded ? 'Checking the saved export status…' : detail}</p>
          </div>
          <dl className="sf-export-facts">
            {slideCount > 0 && <><dt>Slides</dt><dd className="font-mono">{slideCount}</dd></>}
            <dt>Theme</dt><dd>{hasPinnedThemes ? <Suspense fallback="Reading saved themes…">
              <ExportThemeNames slides={slides} standardTheme={standardTheme} />
            </Suspense> : standardTheme}</dd>
            <dt>File format</dt><dd>PowerPoint (.pptx)</dd>
            {size && <><dt>File size</dt><dd className="font-mono">{size}</dd></>}
          </dl>
          {failed && <Alert tone="error" title="Could not generate the file">
            {generation.error || 'The export did not finish. Try generating the PowerPoint again.'}
          </Alert>}
          {job.startError && <Alert tone="error" title="Could not start the export">{job.startError}</Alert>}
          {job.readError && <Alert tone="error" title="Could not check export status">
            <p>{job.readError.message}</p>
            <Button variant="secondary" size="sm" loading={job.checking} onClick={job.refresh}>Check status</Button>
          </Alert>}
          <div className={finishing ? 'sf-export-actions motion-enter' : 'sf-export-actions'}>
            {active ? <ExportClock key={generation.jobId || record.id} queuedAt={generation.queuedAt} processing={processing} /> :
              ready ? <PowerPointDownload key={generation.artifact?.jobId || record.id} record={record}
                disabled={checking} onUnavailable={job.refresh} /> :
              <Button onClick={job.start} loading={job.starting} disabled={!slideCount || checking}>
                <Icon name="export" />
                {job.starting ? 'Starting export…' : failed ? 'Retry generation' : generation.stale ? 'Regenerate PowerPoint' : 'Generate PowerPoint'}
              </Button>}
            <div className="sf-export-secondary">
              {!active && <ButtonLink to={editor} state={locationState} variant="secondary">Preview &amp; Edit</ButtonLink>}
              <Link to={project} className="sf-export-return">Return to project</Link>
            </div>
          </div>
        </section>
        <ExportQuality record={record} editor={editor} active={active} ready={ready}>
          {ready && <Warnings entries={generation.warnings} />}
        </ExportQuality>
        <ReviewSources files={record.sourceFiles} project={project} />
      </aside>
    </div>
  </div>;
}
