import { useEffect, useMemo, useRef, useState } from 'react';
import { proposeContinuation, reviewSequence } from '../../../../server/src/services/presentation/design/advanced/review.js';
import { resolveDesignSlide } from '../../../../server/src/services/presentation/design/resolveSlide.js';
import Button from '../ui/Button.jsx';
import Alert from '../ui/Alert.jsx';
import SlideCanvas from './SlideCanvas.jsx';

export default function CompositionReview({ plan, index, scene, theme, version, maxSlides, disabled, onAccept, onClose, visualAssets }) {
  const dialog = useRef(null);
  const [layoutId, setLayoutId] = useState(scene.comparison.resolved.id);
  const [proposal, setProposal] = useState(null);
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const slide = plan.slides[index];
  const selected = scene.comparison.candidates.find(({ id }) => id === layoutId);
  const comparison = useMemo(() => {
    if (!selected) return null;
    const entry = { ...slide, design: { ...slide.design, layout: { id: selected.id, version: selected.version } } };
    return { entry, scene: resolveDesignSlide(entry, plan, { visualAssets }) };
  }, [selected, slide, plan, visualAssets]);
  const runs = useMemo(() => reviewSequence(plan, visualAssets), [plan, visualAssets]);
  const continuation = proposal?.pages[page];
  const continuedScene = useMemo(() => continuation && resolveDesignSlide(continuation, proposal.plan), [continuation, proposal]);
  useEffect(() => { dialog.current.showModal(); }, []);

  async function accept(next) {
    setSaving(true);
    setError(null);
    try {
      await onAccept(next, version);
    } catch (failure) {
      setError(failure.details?.[0]?.message ?? failure.message);
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className="deck-dialog deck-composition-dialog" aria-labelledby="composition-review-heading"
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
      <h2 id="composition-review-heading">Composition review</h2>
      <p>Slide {slide.slideNumber} · saved version {version}</p>
      <p>{scene.comparison.fallback ? 'The saved pin is using a compatible fallback.' : 'The saved pin is displayed.'}
        {scene.comparison.reflowed ? ' Text was reflowed within the approved type floors.' : ''}</p>
      <label className="deck-composition-choice">Compare a layout
        <select value={layoutId} onChange={(event) => { setLayoutId(event.target.value); setProposal(null); }}>
          {scene.comparison.candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>
            {candidate.label}{candidate.id === scene.comparison.requested.id ? ' · saved pin' : ''}
            {candidate.eligible ? '' : ' · does not fit'}
          </option>)}
        </select>
      </label>
      {selected?.reasons.length > 0 && <ul>{selected.reasons.map(({ code, message, slot }, n) =>
        <li key={`${code}:${n}`}>{slot ? `${slot}: ` : ''}{message}</li>)}</ul>}
      {comparison && !proposal?.pages.length && <div className="deck-composition-pair">
        <figure><figcaption>Current</figcaption><SlideCanvas slide={slide} theme={theme} scene={scene} /></figure>
        <figure><figcaption>{comparison.scene.comparison.fallback ? 'Candidate’s displayed fallback' : 'Candidate'}</figcaption>
          <SlideCanvas slide={comparison.entry} theme={theme} scene={comparison.scene} /></figure>
      </div>}
      <div className="deck-inline">
        <Button size="sm" variant="secondary" disabled={disabled || saving || !selected?.eligible
          || layoutId === scene.comparison.requested.id} onClick={() => accept({
          ...plan, slides: plan.slides.with(index, comparison.entry),
        })}>Use this layout</Button>
        <Button size="sm" variant="secondary" disabled={saving} onClick={() => {
          setPage(0);
          setProposal(proposeContinuation(plan, index, { maxSlides }));
        }}>Preview continuation</Button>
      </div>
      {proposal?.reason && <p role="status">{proposal.reason}</p>}
      {continuation && <section aria-label="Continuation preview">
        <p>Part {page + 1} of {proposal.pages.length} · {plan.slides.length} → {proposal.plan.slides.length} slides.
          {slide.textPlacement && ' Saved positions stay with the first page; see its fit diagnostics.'}</p>
        <SlideCanvas slide={continuation} theme={theme} scene={continuedScene} />
        {continuedScene.diagnostics.map(({ code, message, slot }, n) => <p key={`${code}:${n}`}>{slot}: {message}</p>)}
        <div className="deck-inline">
          <Button size="sm" variant="secondary" disabled={page === 0 || saving} onClick={() => setPage(page - 1)}>Previous part</Button>
          <Button size="sm" variant="secondary" disabled={page + 1 === proposal.pages.length || saving}
            onClick={() => setPage(page + 1)}>Next part</Button>
          <Button size="sm" disabled={disabled || saving} onClick={() => accept(proposal.plan)}>Apply continuation</Button>
        </div>
      </section>}
      {scene.visualizationReview && <details>
        <summary>Visualization eligibility</summary>
        <p>Requested: {scene.visualizationReview.requested} · Displayed: {scene.visualizationReview.resolved}</p>
        <ul>{(scene.visualizationReview.candidates ?? []).map(({ form, eligible, reasons }) => <li key={form}>
          {form}: {eligible ? 'Eligible' : reasons.map(({ message }) => message).join(' ')}
        </li>)}</ul>
      </details>}
      <details><summary>Deck rhythm ({runs.length} repeated {runs.length === 1 ? 'run' : 'runs'})</summary>
        {runs.map(({ start, end, alternatives }) => <p key={start}>
          Slides {start + 1}–{end + 1} repeat one composition.
          {alternatives.length ? alternatives.map(({ index: n, candidate }) => ` Slide ${n + 1}: ${candidate.label}.`)
            : ' No compatible alternate treatment.'}
        </p>)}
      </details>
      {disabled && <p>Save your changes before applying a reviewed composition.</p>}
      {error && <Alert tone="error">{error}</Alert>}
      <Button size="sm" variant="ghost" disabled={saving} onClick={onClose}>Close composition review</Button>
    </dialog>
  );
}
