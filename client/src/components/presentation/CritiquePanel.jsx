import { useRef, useState } from 'react';
import usePresentationQuality, { qualityIsRunning } from '../../hooks/usePresentationQuality.js';
import useRefinement, { refinementIsRunning } from '../../hooks/useRefinement.js';
import Button from '../ui/Button.jsx';
import RefinementDialog from './RefinementDialog.jsx';

const categories = {
  clarity: 'Content clarity',
  narrative: 'Narrative and structure',
  audience: 'Audience suitability',
  visual: 'Visual communication',
  data: 'Data communication',
  evidence: 'Source and evidence',
};
const severities = { warning: 'Warning', info: 'Info' };

function CritiqueFindings({ report, slides, onViewSlide, refinementAction }) {
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const findings = report.findings.filter((finding) =>
    (!category || finding.category === category) && (!severity || finding.severity === severity));
  return <>
    {!report.audienceReviewed && <p className="deck-muted">Audience suitability was skipped because no specific audience was declared.</p>}
    {report.findings.length === 0 ? <p>The review found no advisory issues.</p> : <>
      <div className="deck-fields deck-quality-filters">
        <label>AI review category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {Object.entries(categories).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <label>AI review severity
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="">All severities</option>
            {Object.entries(severities).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {findings.length === 0 && <p role="status">No AI findings match these filters.</p>}
      <ul className="deck-quality-list" aria-label="AI critique findings">
        {findings.map((finding) => <li key={finding.id} data-severity={finding.severity}>
          <div className="deck-quality-meta">
            <span className="deck-quality-badge" data-severity={finding.severity}>{severities[finding.severity]}</span>
            <span>{categories[finding.category]}</span>
            <span>{finding.scope === 'presentation' ? 'Presentation' : `Slide ${finding.slideNumber}`}</span>
          </div>
          <h4>{finding.title}</h4>
          <p>{finding.explanation}</p>
          <p><strong>AI confidence:</strong> {finding.confidence}</p>
          <p className="deck-quality-next"><strong>Suggested improvement:</strong> {finding.suggestion}</p>
          <details>
            <summary>Supporting evidence</summary>
            {finding.evidence.map(({ slideNumber, field, excerpt }) => (
              <p key={`${slideNumber}:${field}`}><strong>Slide {slideNumber}, {field}:</strong> {excerpt}</p>
            ))}
            {finding.sourceReferences.length > 0 && <>
              <p><strong>Verified source locations</strong> (the interpretation is advisory):</p>
              {finding.sourceReferences.map(({ fileId, refKey, fileName, label }) =>
                <p key={`${fileId}:${refKey}`}>{fileName} · {label}</p>)}
            </>}
          </details>
          {finding.scope === 'slide' && slides[finding.slideNumber - 1]?.slideNumber === finding.slideNumber &&
            <Button size="sm" variant="secondary" onClick={() => onViewSlide(finding.slideNumber)}>View affected slide {finding.slideNumber}</Button>}
          {refinementAction(finding)}
        </li>)}
      </ul>
    </>}
  </>;
}

const refinementLabels = {
  queued: 'AI refinement queued', processing: 'Generating AI refinement…', ready: 'AI refinement ready for review',
  failed: 'AI refinement failed', stale: 'AI refinement is stale. Run a review for the latest revision.',
  expired: 'AI refinement expired', rejected: 'AI refinement rejected', applied: 'AI refinement applied',
};

export default function CritiquePanel({ presentationId, planVersion, dirty, disabled, plan, theme, onViewSlide, onAcceptRefinement }) {
  const { quality: review, previouslyAnalyzed, pending: critiquePending, error, refresh, analyze } =
    usePresentationQuality(presentationId, planVersion, 'critique');
  const mismatch = review && review.presentationVersion !== planVersion;
  const savedReport = !mismatch && !error && review?.status === 'current' ? review.report : null;
  const report = dirty ? null : savedReport;
  const considerRefinement = savedReport?.findings.some(({ category, topic, scope }) =>
    scope === 'slide' && category === 'clarity' && ['unclear-title', 'weak-message'].includes(topic));
  const refinement = useRefinement(presentationId, planVersion, savedReport?.analyzedAt, considerRefinement);
  const latest = refinement.data?.latest;
  const currentProposal = latest?.status === 'ready' ? latest.proposal : null;
  const [preview, setPreview] = useState(null);
  const [decisionError, setDecisionError] = useState(null);
  const [savingDecision, setSavingDecision] = useState(false);
  const deciding = useRef(false);
  const pending = Boolean(refinement.pending);
  const matching = refinement.data?.presentationVersion === planVersion
    && refinement.data?.critiqueAnalyzedAt === savedReport?.analyzedAt;
  const eligible = matching ? refinement.data.eligibleFindingIds ?? [] : [];
  const reviewOpen = preview?.planVersion === planVersion;
  const proposal = matching && currentProposal?.id === preview?.id ? currentProposal : null;
  const reviewFinding = savedReport?.findings.find(({ id }) => id === proposal?.findingId);

  async function decide(accept) {
    if (!proposal || dirty || disabled || pending || deciding.current || refinement.error) return;
    deciding.current = true;
    setSavingDecision(true);
    setDecisionError(null);
    try {
      if (accept) {
        await onAcceptRefinement(proposal);
        setPreview(null);
      } else if (await refinement.reject(proposal.id)) {
        setPreview(null);
      }
    } catch (failure) {
      setDecisionError(failure.message);
      refinement.refresh();
      if (failure.status === 409) refresh();
    } finally {
      deciding.current = false;
      setSavingDecision(false);
    }
  }

  function refinementAction(finding) {
    if (!eligible.includes(finding.id)) return null;
    if (currentProposal?.findingId === finding.id) {
      return <Button size="sm" variant="secondary" disabled={disabled || pending || Boolean(refinement.error)} onClick={(event) => {
        setDecisionError(null);
        setPreview({ id: currentProposal.id, planVersion, trigger: event.currentTarget });
      }}>Review AI proposal</Button>;
    }
    if (!refinement.data.providerAvailable || refinementIsRunning(latest) || currentProposal || refinement.error) return null;
    return <Button size="sm" variant="secondary" disabled={disabled || pending} onClick={() => refinement.request(finding.id)}>
      {latest?.status === 'failed' && latest.findingId === finding.id ? 'Retry AI refinement' : 'Preview AI improvement'}
    </Button>;
  }
  const running = qualityIsRunning(review) || critiquePending === 'analyze';
  let label = 'AI review not requested';
  let detail = '';
  let tone = 'neutral';
  if (error) {
    label = 'Could not check AI review';
    tone = 'error';
  } else if (mismatch || review?.status === 'stale' || (dirty && previouslyAnalyzed)) {
    label = 'AI review is stale';
    tone = 'stale';
    detail = mismatch ? 'Reload to review the latest saved presentation.'
      : dirty ? 'Save your edits before requesting a new review.'
        : 'The saved presentation, sources or AI configuration changed.';
  } else if (running) {
    label = critiquePending === 'analyze' ? 'Requesting AI review…'
      : review.status === 'queued' ? 'AI review queued' : 'AI review processing';
    tone = 'progress';
    detail = 'You can keep editing. Changes may make this review stale.';
  } else if (!review) {
    label = 'Checking AI review status…';
  } else if (review.status === 'unavailable' || review.status === 'failed') {
    label = review.status === 'unavailable' ? 'AI review unavailable' : 'AI review failed';
    tone = 'error';
  } else if (report) {
    label = 'AI review current';
    tone = 'current';
  }
  return <section className="deck-quality-summary deck-critique" aria-labelledby="deck-critique-title">
    <h3 id="deck-critique-title">AI critique</h3>
    <p>Run a review to share a bounded summary of the saved deck and selected source excerpts with the configured AI provider. Design advice uses layout data; no rendered slides are inspected.</p>
    <div className="deck-quality-status" data-tone={tone} role="status">
      <strong>{label}</strong>
      {detail && <p>{detail}</p>}
    </div>
    {(error || review?.error) && <p role="alert">{error || review.error}</p>}
    {review?.sourcesBusy && <p className="deck-muted">Wait for the source files to finish processing before running a review.</p>}
    {error && <Button size="sm" variant="secondary" disabled={Boolean(critiquePending)} onClick={refresh}>Check AI review status</Button>}
    {!error && !mismatch && review?.reviewAvailable && !running &&
      <Button size="sm" variant="secondary" disabled={dirty || disabled || Boolean(critiquePending)} onClick={analyze}>
        {review.status === 'failed' ? 'Retry AI Review' : 'Run AI Review'}
      </Button>}
    {(refinement.pending === 'request' || latest) && <p role="status">
      {refinement.pending === 'request' ? 'Requesting AI refinement…' : refinementLabels[latest.status]}
    </p>}
    {eligible.length > 0 && refinement.data?.providerAvailable === false && <p role="status">AI refinement is unavailable.</p>}
    {refinement.error && !reviewOpen && <div role="alert">
      <p>{refinement.error}</p>
      <Button size="sm" variant="secondary" onClick={refinement.refresh}>Check refinement status</Button>
    </div>}
    {latest?.error && <p role="alert">{latest.error}</p>}
    {report && <CritiqueFindings key={report.analyzedAt} report={report} slides={plan.slides}
      onViewSlide={onViewSlide} refinementAction={refinementAction} />}
    {reviewOpen && <RefinementDialog proposal={proposal} finding={reviewFinding} plan={plan} themeId={theme}
      trigger={preview.trigger} disabled={dirty || disabled || Boolean(refinement.error)} busy={savingDecision || pending}
      error={decisionError || refinement.error} onApply={() => decide(true)} onReject={() => decide(false)} onClose={() => setPreview(null)} />}
  </section>;
}
