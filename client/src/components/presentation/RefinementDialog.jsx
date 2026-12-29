import { useEffect, useId, useRef } from 'react';
import { resolveTheme } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import Button from '../ui/Button.jsx';
import SlideCanvas from './SlideCanvas.jsx';
import { previewLayout } from './previewLayout.js';
import { resolvePreview } from './resolvePreview.js';

function PreviewSlide({ label, slide, plan, theme }) {
  const { scene, error } = resolvePreview(slide, plan);
  return <figure aria-label={label}>
    <figcaption>{label}</figcaption>
    {error && <p role="alert">{error}</p>}
    <SlideCanvas slide={slide} theme={theme} scene={scene} items={error || scene ? [] : previewLayout(slide, plan, theme)} />
  </figure>;
}

export default function RefinementDialog({ proposal, finding, plan, themeId, trigger, disabled, busy, error, onApply, onReject, onClose }) {
  const dialog = useRef(null);
  const label = useId();
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      element.close();
      queueMicrotask(() => {
        if (trigger?.isConnected && !trigger.disabled) trigger.focus();
        else document.getElementById('deck-panel-title')?.focus({ preventScroll: true });
      });
    };
  }, [trigger]);
  const operation = proposal?.operation;
  const slide = operation && plan.slides[operation.slideNumber - 1];
  const valid = slide && slide.slideNumber === operation.slideNumber && slide.title === operation.original && finding;
  const theme = resolveTheme(themeId);
  return <dialog ref={dialog} aria-labelledby={label} className="deck-dialog deck-fix-dialog deck-refinement-dialog"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id={label}>Review AI headline improvement</h2>
    {valid ? <>
      <p className="deck-muted">Slide {operation.slideNumber} · Saved revision {proposal.planVersion} · Expires at {new Date(proposal.expiresAt).toLocaleTimeString()}</p>
      <p><strong>Original AI critique:</strong> {finding.title} — {finding.explanation}</p>
      <dl className="deck-refinement-diff">
        <div><dt>Original title</dt><dd>{operation.original}</dd></div>
        <div><dt>Proposed title</dt><dd>{operation.original}<mark>{` — ${operation.excerpt}`}</mark></dd></div>
      </dl>
      <div className="deck-refinement-slides">
        <PreviewSlide label="Original slide" slide={slide} plan={plan} theme={theme} />
        <PreviewSlide label="Proposed slide" slide={{ ...slide, title: operation.proposed }} plan={plan} theme={theme} />
      </div>
      <p><strong>Expected improvement:</strong> {operation.reason === 'surface-takeaway'
        ? 'Bring an existing takeaway into the heading so it is easier to find.'
        : 'Make the topic easier to identify from the heading.'}</p>
      <p><strong>Server checks:</strong> The original title and complete selected line are unchanged. Existing slide citations resolve, layout and text fit are preserved, and there are no new deterministic findings.</p>
      {proposal.unresolved.length > 0 && <p><strong>Remaining deterministic findings:</strong> {proposal.unresolved.map(({ title }) => title).join('; ')}.</p>}
      <p className="deck-muted">Moving an existing line into the heading changes its emphasis. Verify that emphasis and attribution before accepting; these checks do not establish factual correctness.</p>
    </> : <p role="status">This proposal is no longer available for this revision. Close the preview and check the latest status.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="deck-inline deck-fix-dialog-actions">
      <Button size="sm" variant="ghost" onClick={onClose} disabled={busy} autoFocus>Close preview</Button>
      {valid && <>
        <Button size="sm" variant="secondary" onClick={onReject} disabled={busy || disabled}>Reject refinement</Button>
        <Button size="sm" onClick={onApply} disabled={busy || disabled}>{busy ? 'Saving decision…' : 'Accept refinement'}</Button>
      </>}
    </div>
  </dialog>;
}
