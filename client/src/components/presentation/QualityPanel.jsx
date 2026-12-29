import { useEffect, useRef, useState } from 'react';
import usePresentationQuality, { qualityIsRunning } from '../../hooks/usePresentationQuality.js';
import { previewQualityFixes } from '../../services/presentation.service.js';
import Button from '../ui/Button.jsx';
import CritiquePanel from './CritiquePanel.jsx';
import QualityFixDialog, { qualityFixElementLabel } from './QualityFixDialog.jsx';

const severities = { critical: 'Critical', warning: 'Warning', info: 'Info' };
const categoryLabel = (category) => category[0].toUpperCase() + category.slice(1);
const MAX_SELECTED = 8;

function Findings({ report, slides, onViewSlide, fixesDisabled, onApplyFixes, onFixError, clearFixError }) {
  const [severity, setSeverity] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState([]);
  const [review, setReview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const previewRequest = useRef(null);
  const applyPending = useRef(false);
  const { summary, findings } = report;
  const categories = Object.entries(summary.categoryCounts);
  const filtered = findings.filter((finding) =>
    (!severity || finding.severity === severity) && (!category || finding.category === category));

  useEffect(() => () => previewRequest.current?.abort(), []);

  const inputFor = (findingIds) => ({
    planVersion: report.presentationVersion, reportUpdatedAt: report.updatedAt, findingIds,
  });

  async function openPreview(findingIds, trigger) {
    if (previewRequest.current || fixesDisabled) return;
    const controller = new AbortController();
    previewRequest.current = controller;
    setPreviewing(true);
    clearFixError();
    try {
      const input = inputFor(findingIds);
      const preview = await previewQualityFixes(report.presentationId, input, controller.signal);
      if (!controller.signal.aborted) setReview({ input, preview, trigger });
    } catch (error) {
      if (!controller.signal.aborted) onFixError(error);
    } finally {
      previewRequest.current = null;
      if (!controller.signal.aborted) setPreviewing(false);
    }
  }

  async function applyPreview() {
    if (!review || fixesDisabled || applyPending.current) return;
    applyPending.current = true;
    setApplying(true);
    clearFixError();
    try {
      await onApplyFixes({ ...review.input, confirmationToken: review.preview.confirmationToken, confirmed: true });
    } catch (error) {
      onFixError(error, true);
    } finally {
      setReview(null);
      applyPending.current = false;
      setApplying(false);
    }
  }

  return <>
    <section className="deck-quality-summary" aria-labelledby="deck-quality-summary">
      <h3 id="deck-quality-summary">Quality summary</h3>
      <p><strong>{summary.total}</strong> {summary.total === 1 ? 'finding' : 'findings'} · {summary.slideCount} {summary.slideCount === 1 ? 'slide' : 'slides'} checked</p>
      <ul className="deck-quality-ledger" aria-label="Severity counts">
        {Object.entries(severities).map(([value, label]) => (
          <li data-severity={value} key={value}><span>{label}</span>{' '}<strong>{summary.severityCounts[value]}</strong></li>
        ))}
      </ul>
      <ul className="deck-quality-badges" aria-label="Category counts">
        {categories.map(([value, count]) => (
          <li className="deck-quality-badge" key={value}>{categoryLabel(value)} {count}</li>
        ))}
      </ul>
      {summary.omitted > 0 && <p>{summary.omitted} {summary.omitted === 1 ? 'finding was' : 'findings were'} omitted from this report’s list.</p>}
      {report.pictureReuse?.length > 0 && <details><summary>Repeated source pictures</summary>
        <ul>{report.pictureReuse.map((numbers, index) => <li key={index}>Same picture on slides {numbers.join(', ')}.</li>)}</ul>
      </details>}
    </section>
    {summary.total === 0 ? <p>No issues were found by the deterministic checks.</p> : <>
      <div className="deck-fields deck-quality-filters">
        <label>Severity
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="">All</option>
            {Object.entries(severities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>Category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categories.map(([value]) => <option key={value} value={value}>{categoryLabel(value)}</option>)}
          </select>
        </label>
      </div>
      <p role="status">{filtered.length
        ? `Showing ${filtered.length} of ${findings.length} listed findings.`
        : 'No listed findings match these filters.'}</p>
      {selected.length > 0 && <div className="deck-inline deck-fix-selection">
        <span>{selected.length} selected (max {MAX_SELECTED})</span>
        <Button size="sm" variant="secondary" disabled={fixesDisabled || previewing} onClick={(event) => openPreview(selected, event.currentTarget)}>
          Preview selected fixes
        </Button>
        <Button size="sm" variant="ghost" disabled={previewing || applying} onClick={() => setSelected([])}>Clear</Button>
      </div>}
      {previewing && <p role="status">Preparing fix preview…</p>}
      {!!filtered.length && <ul className="deck-quality-list" aria-label="Quality findings">
        {filtered.map((finding) => {
          const { id, severity, category, title, description, recommendation, slideNumber, autoFixable, evidence } = finding;
          const canNavigate = Number.isInteger(slideNumber) && slideNumber > 0
            && slides[slideNumber - 1]?.slideNumber === slideNumber;
          return <li key={id} data-severity={severity}>
            <div className="deck-quality-meta">
              <span className="deck-quality-badge" data-severity={severity}>{severities[severity]}</span>
              <span>{categoryLabel(category)}</span>
              <span>{slideNumber == null ? 'Presentation' : `Slide ${slideNumber}`}</span>
              {autoFixable && <span className="deck-quality-badge deck-fix-badge">Automatic fix candidate</span>}
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
            <p className="deck-quality-next"><strong>Recommendation:</strong>{' '}{recommendation}</p>
            {(canNavigate || autoFixable) && <div className="deck-inline">
              {canNavigate && <Button size="sm" variant="secondary" onClick={() => onViewSlide(slideNumber)}>
                View slide {slideNumber}
              </Button>}
              {autoFixable && <Button size="sm" variant="secondary" disabled={fixesDisabled || previewing}
                onClick={(event) => openPreview([id], event.currentTarget)}>Preview fix</Button>}
            </div>}
            {autoFixable && <label className="deck-fix-select">
              <input type="checkbox" aria-label={`Select ${title}, slide ${slideNumber}: ${evidence?.elements?.join(' and ') ?? id}`}
                checked={selected.includes(id)} disabled={fixesDisabled || previewing || (!selected.includes(id) && selected.length >= MAX_SELECTED)}
                onChange={(event) => setSelected(event.target.checked ? [...selected, id] : selected.filter((item) => item !== id))} />
              Select for batch
            </label>}
          </li>;
        })}
      </ul>}
    </>}
    {review && <QualityFixDialog preview={review.preview} trigger={review.trigger} applying={applying} disabled={fixesDisabled}
      onApply={applyPreview} onClose={() => setReview(null)} />}
  </>;
}

export default function QualityPanel({ presentationId, planVersion, dirty, plan, theme, onViewSlide, fixesDisabled, onApplyFixes, onAcceptRefinement }) {
  const { quality, previouslyAnalyzed, pending, error, refresh, analyze } = usePresentationQuality(presentationId, planVersion);
  const [fixError, setFixError] = useState(null);
  const versionMismatch = quality && quality.presentationVersion !== planVersion;
  const running = qualityIsRunning(quality);
  const report = !error && !dirty && !versionMismatch && quality?.status === 'current'
    && quality.reportStatus === 'current' && quality.report?.presentationId === presentationId
    && quality.report.presentationVersion === planVersion ? quality.report : null;
  const stale = !report && (previouslyAnalyzed || versionMismatch || quality?.status === 'stale');
  const failed = quality?.status === 'failed';
  let label = 'Not analyzed';
  let tone = 'neutral';
  let detail = 'This presentation has not been quality-checked.';
  if (running || pending === 'analyze') {
    label = 'Analysis in progress';
    tone = 'progress';
    detail = pending === 'analyze' ? 'Requesting analysis…'
      : quality.status === 'queued' ? 'Analysis is queued. You can keep editing while it waits.'
        : 'Checking the saved presentation. You can keep editing.';
  } else if (error) {
    label = 'Quality check unavailable';
    tone = 'error';
    detail = null;
  } else if (report) {
    label = 'Current';
    tone = 'current';
    detail = 'This report matches the saved presentation and its source revisions.';
  } else if (versionMismatch || stale && !failed) {
    label = 'Stale';
    tone = 'stale';
    detail = versionMismatch ? 'The saved presentation changed outside this workspace. Reload to review the latest version.'
      : dirty ? 'The previous report does not cover your unsaved edits.'
        : pending && !quality ? 'Checking the report against the latest saved version…'
          : quality?.job?.status === 'stale' && quality.reportStatus === 'none'
            ? 'The pending analysis no longer matches the saved presentation or its sources.'
            : 'The previous report no longer matches the saved presentation or its sources.';
  } else if (failed) {
    label = 'Analysis failed';
    tone = 'error';
    detail = stale ? 'The previous report is stale.' : null;
  } else if (!quality) {
    label = 'Loading quality status…';
    detail = null;
  }

  return <div className="deck-panel-body deck-quality" aria-label="Presentation quality">
    <h3>Deterministic checks</h3>
    <div role="status" className="deck-quality-status" data-tone={tone}>
      <strong>{label}</strong>
      {detail && <p>{detail}</p>}
    </div>
    {error && <p role="alert">{error}</p>}
    {fixError && fixError.version === planVersion && <p role="alert">{fixError.message}</p>}
    {!error && failed && <p role="alert">{quality.job?.error || 'Quality analysis could not be completed.'}</p>}
    {quality?.sourcesBusy && <p className="deck-muted">Wait for source processing to finish before running analysis.</p>}
    {dirty && <p className="deck-muted">Save your changes before analyzing. Findings and slide links are hidden until the report matches.</p>}
    {error && <Button size="sm" variant="secondary" disabled={Boolean(pending)} onClick={refresh}>Check quality status</Button>}
    {!error && !versionMismatch && quality?.reanalysisAvailable && !running && pending !== 'analyze' &&
      <Button size="sm" disabled={dirty || Boolean(pending)} onClick={analyze}>
        {failed ? 'Retry analysis' : stale ? 'Rerun analysis' : 'Analyze presentation'}
      </Button>}
    {(running || pending === 'analyze') && !error && <Button size="sm" variant="secondary" disabled>Analysis in progress</Button>}
    {report && <Findings key={`${report.presentationVersion}:${report.updatedAt}`} report={report} slides={plan.slides}
      onViewSlide={onViewSlide} fixesDisabled={fixesDisabled || Boolean(pending)} onApplyFixes={onApplyFixes}
      clearFixError={() => setFixError(null)} onFixError={(failure, applying = false) => {
        const uncertain = applying && (!failure.status || failure.status >= 500);
        setFixError({ version: planVersion, message: uncertain
          ? `${failure.message} Check the saved revision before trying again.` : failure.message });
        if (uncertain || failure.status === 409) refresh();
      }} />}
    <CritiquePanel presentationId={presentationId} planVersion={planVersion} dirty={dirty}
      disabled={fixesDisabled} plan={plan} theme={theme} onViewSlide={onViewSlide} onAcceptRefinement={onAcceptRefinement} />
  </div>;
}
