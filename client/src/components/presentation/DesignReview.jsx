import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveTheme } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import { pictureKey } from '../../../../server/src/services/presentation/design/ownedPictures.js';
import { getDesignRecommendation, rejectDesignRecommendation, requestDesignRecommendation } from '../../services/presentation.service.js';
import useSlideAsset from '../../hooks/useSlideAsset.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import SlideCanvas from './SlideCanvas.jsx';
import { resolvePreview } from './resolvePreview.js';
import { previewLayout } from './previewLayout.js';
import { galleryThemes } from './ThemeGallery.jsx';

const running = new Set(['queued', 'processing']);
const statuses = { queued: 'Waiting for the design worker…', processing: 'Checking eligible design options…',
  stale: 'This recommendation no longer matches the current presentation or its sources.',
  expired: 'This recommendation expired.', rejected: 'Recommendation dismissed.', applied: 'Design recommendation applied.' };

export default function DesignReview({ record, plan, theme, dirty, onClose, onAccept, initial }) {
  const dialog = useRef(null);
  const [state, setState] = useState(initial ?? null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [index, setIndex] = useState(0);
  const [sourcePictures, setSourcePictures] = useState(true);
  const pending = running.has(state?.status);
  const needsPreview = state?.status === 'ready' && !state.preview;
  const expectedId = initial?.id;

  useEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    node.showModal();
    return () => { node.close(); trigger?.focus(); };
  }, []);

  useEffect(() => {
    if (state && !pending && !needsPreview) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getDesignRecommendation(record.id, controller.signal).then((next) => {
        if (!controller.signal.aborted) setState(expectedId && next.id !== expectedId
          ? { status: 'stale', writesEnabled: next.writesEnabled } : next);
      }).catch((failure) => {
        if (!controller.signal.aborted) { setError(failure.message); setState({ status: 'failed' }); }
      });
    }, state ? 600 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [record.id, pending, needsPreview, state, expectedId]);

  const assets = useMemo(() => new Map((state?.visuals ?? []).map((asset) => [pictureKey(asset.ref), asset])), [state]);
  const summary = state?.summary;
  const change = summary?.changes[index];
  const before = change && plan.slides[change.slideNumber - 1];
  const after = change && (change.slideId ? state.preview?.slides.find(({ design }) => design?.slideId === change.slideId)
    : state.preview?.slides[change.slideNumber - 1]);
  const beforePreview = before && resolvePreview(before, plan, assets);
  const afterPreview = after && resolvePreview(after, state.preview, assets);
  const legacy = useSlideAsset(record.id, before, index);
  const nextTheme = state?.previewStyle ? resolveTheme(state.previewStyle) : theme;
  const manual = Boolean(initial || summary?.mode === 'manual');
  const stale = state && state.planVersion !== record.planVersion;

  async function act(action) {
    setBusy(true);
    setError(null);
    try { await action(); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const request = (deterministic) => act(async () => {
    setIndex(0);
    const result = await requestDesignRecommendation(record.id, { planVersion: record.planVersion, deterministic,
      design: { mode: 'automatic', brief: { allowSourcePictures: sourcePictures } } });
    setState(result.status === 'ready' ? await getDesignRecommendation(record.id) : result);
  });
  return <dialog ref={dialog} className="deck-dialog deck-composition-dialog" aria-labelledby="design-review-heading"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id="design-review-heading">{manual ? 'Review design change' : 'Design recommendation'}</h2>
    <p>{manual ? 'Compare the saved slide with the proposed change before you apply it.'
      : 'Review eligible layouts, visuals and source pictures before saving a design change.'}</p>
    {dirty && <p role="status">Save your draft before requesting or applying a design.</p>}
    {error && <Alert tone="error">{error}</Alert>}
    {stale && <p role="status">The workspace has a different saved revision.</p>}
    {state?.error && <Alert tone="error">{state.error}</Alert>}
    {statuses[state?.status] && <p role="status">{statuses[state.status]}</p>}
    {!manual && state?.writesEnabled === false && <p>Premium design changes are disabled on this server.</p>}
    {!manual && <label><input type="checkbox" checked={sourcePictures} disabled={pending || busy}
      onChange={(event) => setSourcePictures(event.target.checked)} /> Consider pictures from cited sources</label>}
    {summary && <>
      <p><strong>{galleryThemes.find(({ id }) => id === summary.theme)?.name}</strong>
        {' · '}{({ mock: 'Mock AI', ai: 'AI recommendation', mixed: 'AI with deterministic fallback', deterministic: 'Deterministic', manual: 'Manual design' })[summary.mode]}
        {summary.inferredPurpose && ` · AI-inferred purpose: ${summary.inferredPurpose}`}</p>
      {summary.diagnostics.map((message) => <p key={message}>{message}</p>)}
      {summary.signals.length > 0 && <details><summary>Deck rhythm and density</summary>
        <ul>{summary.signals.map(({ kind, from, to }, n) => <li key={n}>{kind.replaceAll('-', ' ')} · {from === to ? `slide ${from}` : `slides ${from}–${to}`}</li>)}</ul>
      </details>}
      {!summary.changes.length && <p>{manual ? 'This design already matches the saved presentation.' : 'No eligible design changes were recommended.'}</p>}
      {change && <label>Review slide <select aria-label="Design preview slide" value={index} onChange={(event) => setIndex(Number(event.target.value))}>
        {summary.changes.map((item, n) => <option key={item.slideNumber} value={n}>Slide {item.slideNumber} · {item.layout}</option>)}
      </select></label>}
      {change && <p>{change.explanation}{change.visual && ` · ${change.visual}`}{change.picture && ' · cited source picture'}
        {change.continuation && ` · ${change.continuation} pages`}</p>}
      {(beforePreview?.error || afterPreview?.error || legacy.status === 'error') && <Alert tone="error">The slide preview is unavailable.</Alert>}
      {legacy.status === 'loading' && <p role="status">Loading source material for this slide…</p>}
      {before && after && !beforePreview.error && !afterPreview.error && legacy.status === 'ready' && <div className="deck-composition-pair">
        <figure><figcaption>Saved</figcaption><SlideCanvas slide={before} theme={theme} scene={beforePreview.scene}
          items={beforePreview.scene ? [] : previewLayout(before, plan, theme, legacy.value)} /></figure>
        <figure><figcaption>{manual ? 'Proposed' : 'Recommended'}</figcaption><SlideCanvas slide={after} theme={nextTheme} scene={afterPreview.scene}
          items={afterPreview.scene ? [] : previewLayout(after, state.preview, nextTheme, legacy.value)} /></figure>
      </div>}
    </>}
    <div className="deck-inline">
      <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>Close</Button>
      {!manual && <>
        <Button size="sm" variant="secondary" disabled={!state?.writesEnabled || pending || busy || dirty} onClick={() => request(false)}>Recommend design</Button>
        <Button size="sm" variant="secondary" disabled={!state?.writesEnabled || pending || busy || dirty} onClick={() => request(true)}>Use deterministic recommendations</Button>
      </>}
      {state?.id && (pending || state.status === 'ready') && <Button size="sm" variant="secondary" disabled={busy || stale}
        onClick={() => act(async () => setState(await rejectDesignRecommendation(record.id, state.id, record.planVersion)))}>
        {pending ? 'Cancel request' : manual ? 'Reject design change' : 'Reject recommendation'}</Button>}
      {state?.status === 'ready' && <Button size="sm" disabled={busy || dirty || stale || !after || !summary?.changes.length
        || beforePreview?.error || afterPreview?.error || legacy.status !== 'ready'}
        onClick={() => act(() => onAccept(state.id, state.planVersion))}>{manual ? 'Apply design change' : 'Apply recommended design'}</Button>}
    </div>
  </dialog>;
}
