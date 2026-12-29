import { useEffect, useRef, useState } from 'react';
import { resolveTheme } from '../../../../server/src/services/presentation/pptx/pptxTheme.js';
import { getExportReview, getVersion, getVersionAsset, listVersions, saveVersion } from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import SlideCanvas from './SlideCanvas.jsx';
import { previewLayout } from './previewLayout.js';
import { resolvePreview } from './resolvePreview.js';
import { pictureKey } from '../../../../server/src/services/presentation/design/ownedPictures.js';
import { PicturePreviewContext } from './SourcePicture.jsx';

const REASONS = {
  initial: 'Initial plan', named: 'Named checkpoint', 'before-regeneration': 'Before plan regeneration',
  'before-fix': 'Before Quality fixes', 'before-refinement': 'Before AI refinement', 'before-restore': 'Before restore',
  'before-design': 'Before design change',
};
const dateLabel = (date) => new Date(date).toLocaleString();
const statusLabel = (status) => status?.replaceAll('_', ' ') || 'Unavailable';

function WorkspaceDialog({ title, onClose, children, busy = false }) {
  const dialog = useRef(null);
  const close = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    if (!node.open) node.showModal();
    close.current?.focus();
    return () => {
      node.close();
      trigger?.focus();
    };
  }, []);
  return (
    <dialog ref={dialog} className="deck-dialog deck-version-dialog" aria-labelledby="deck-version-heading"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="deck-version-heading">
        <h2 id="deck-version-heading">{title}</h2>
        <Button ref={close} size="sm" variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
      </div>
      {children}
    </dialog>
  );
}

function HistoricalSlide({ presentationId, version, sourceWarning, visuals = [] }) {
  const [index, select] = useState(0);
  const [asset, setAsset] = useState(null);
  const slide = version.plan.slides[index];
  const theme = resolveTheme(version.theme);
  const { scene, error } = resolvePreview(slide, version.plan, new Map(visuals.map((asset) => [pictureKey(asset.ref), asset])));
  const needsSource = !slide.design && (slide.type === 'image' || slide.type === 'chart' && !slide.chartData
    || (slide.type === 'table' || slide.type === 'appendix' && slide.tableRecommendation) && !slide.tableData);
  const shouldLoad = needsSource && !sourceWarning;
  const currentAsset = asset?.number === slide.slideNumber ? asset : null;

  useEffect(() => {
    if (!shouldLoad) return undefined;
    const controller = new AbortController();
    getVersionAsset(presentationId, version.id, slide.slideNumber, controller.signal)
      .then((value) => { if (!controller.signal.aborted) setAsset({ number: slide.slideNumber, value }); })
      .catch(() => { if (!controller.signal.aborted) setAsset({ number: slide.slideNumber, value: null }); });
    return () => controller.abort();
  }, [presentationId, version.id, slide.slideNumber, shouldLoad]);

  return (
    <section className="deck-version-preview" aria-label="Historical slide preview">
      <label>Historical slide
        <select value={index} onChange={(event) => { setAsset(null); select(Number(event.target.value)); }}>
          {version.plan.slides.map(({ slideNumber, title }, slot) =>
            <option key={slideNumber} value={slot}>{slideNumber}. {title}</option>)}
        </select>
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      <PicturePreviewContext.Provider value={{ id: presentationId }}><SlideCanvas slide={slide} theme={theme} scene={scene}
        items={scene || error ? [] : previewLayout(slide, version.plan, theme, currentAsset?.value)}
        assetState={shouldLoad && !currentAsset ? 'loading' : 'ready'} /></PicturePreviewContext.Provider>
      {needsSource && (sourceWarning || currentAsset && !currentAsset.value) &&
        <p role="status">The slide’s source visual is unavailable.</p>}
      <details><summary>Speaker notes</summary><p>{slide.speakerNotes || 'No speaker notes on this slide.'}</p></details>
      <details>
        <summary>Source references ({slide.sourceReferences.length})</summary>
        <ul>{slide.sourceReferences.map(({ fileId, refKey, fileName, label }) =>
          <li key={`${fileId}:${refKey}`}>{fileName || 'Source file'} · {label || refKey}</li>)}</ul>
      </details>
    </section>
  );
}

function Comparison({ details, record }) {
  const { comparison, planVersion, matchesCurrent } = details;
  const { changed, added = [], removed = [], historicalOnly, currentOnly, uncertain, titleChanged, themeChanged, deckFieldsChanged, sourceChanged } = comparison;
  return (
    <section className="deck-version-comparison" aria-label="Comparison with saved deck">
      <h3>Compared with saved revision {planVersion}</h3>
      {planVersion !== record.planVersion && <p role="status">Your editor has a different revision. Reload before restoring.</p>}
      {matchesCurrent && <p>This checkpoint matches the saved deck.</p>}
      {titleChanged && <p>Presentation title changed.</p>}
      {themeChanged && <p>Theme changed.</p>}
      {deckFieldsChanged?.length > 0 && <p>Presentation settings changed: {deckFieldsChanged.join(', ')}.</p>}
      {sourceChanged && <p>Source files or extraction revisions changed.</p>}
      {uncertain && <p>Slides have no permanent IDs. Matches use content and titles; unmatched or duplicate slides may have been edited or moved.</p>}
      <ul>
        {changed.map((slide) => <li key={`changed-${slide.historicalSlide}`}>
          Slide {slide.historicalSlide} → {slide.currentSlide}: {slide.historicalTitle}
          {slide.historicalTitle !== slide.currentTitle && ` → ${slide.currentTitle}`}
          {' · '}{[...slide.categories, ...(slide.reordered ? ['order'] : [])].join(', ')}
        </li>)}
        {added.map(({ slideNumber, title }) => <li key={`added-${slideNumber}`}>Added · {slideNumber}. {title}</li>)}
        {removed.map(({ slideNumber, title }) => <li key={`removed-${slideNumber}`}>Removed · {slideNumber}. {title}</li>)}
        {historicalOnly.map(({ slideNumber, title }) => <li key={`before-${slideNumber}`}>Unmatched in checkpoint · {slideNumber}. {title}</li>)}
        {currentOnly.map(({ slideNumber, title }) => <li key={`after-${slideNumber}`}>Unmatched in saved deck · {slideNumber}. {title}</li>)}
      </ul>
    </section>
  );
}

export function VersionHistoryDialog({ record, dirty, locked, onClose, onSave, onRestore }) {
  const [versions, setVersions] = useState([]);
  const [next, setNext] = useState(null);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const replaceList = ({ versions: entries, next: cursor }) => { setVersions(entries); setNext(cursor); };
  useEffect(() => {
    let cancelled = false;
    listVersions(record.id).then((page) => { if (!cancelled) replaceList(page); })
      .catch((failure) => { if (!cancelled) setError(failure.message); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [record.id]);

  async function run(action) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try { await action(); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }

  return (
    <WorkspaceDialog title="Version history" busy={busy} onClose={onClose}>
      <p>Checkpoints capture saved content, layout, theme and source references. Up to eight are retained for 90 days.</p>
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <p role="status">{notice}</p>}
      {busy && <p role="status">Working…</p>}
      {dirty && <p role="status">Save your draft before creating or restoring a checkpoint.</p>}
      {record.plan && <form className="deck-version-form" onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          const saved = await onSave();
          const result = await saveVersion(record.id, saved.planVersion, name.trim());
          replaceList(await listVersions(record.id));
          setName('');
          setNotice(result.deduplicated ? 'This checkpoint already exists.' : 'Checkpoint saved');
        });
      }}>
        <label>Checkpoint name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label>
        <Button type="submit" size="sm" variant="secondary" disabled={busy || locked || !name.trim()}>
          {dirty ? 'Save draft and checkpoint' : 'Save checkpoint'}
        </Button>
      </form>}
      {versions.length === 0 && !busy && !error && <p>No retained checkpoints yet.</p>}
      <ul className="deck-version-list" aria-label="Retained checkpoints">
        {versions.map((entry) => (
          <li key={entry.id}>
            <button type="button" aria-pressed={selected?.version.id === entry.id} disabled={busy} onClick={() => run(async () => {
              setConfirming(false);
              setSelected(await getVersion(record.id, entry.id));
            })}>
              <strong>{entry.name || REASONS[entry.reason]}</strong>
              <span>Revision {entry.planVersion} · {entry.slideCount} slides · {dateLabel(entry.createdAt)}</span>
            </button>
          </li>
        ))}
      </ul>
      {next && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => {
        const page = await listVersions(record.id, next);
        setVersions((items) => [...items, ...page.versions]);
        setNext(page.next);
      })}>Older checkpoints</Button>}
      {error && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => {
        replaceList(await listVersions(record.id));
        setSelected(null);
        setConfirming(false);
      })}>Refresh history</Button>}
      {selected && <>
        <h3>{selected.version.title} · Read-only checkpoint</h3>
        {selected.sourceWarning && <Alert tone="warning">{selected.sourceWarning}</Alert>}
        <HistoricalSlide key={selected.version.id} presentationId={record.id} version={selected.version}
          sourceWarning={selected.sourceWarning} visuals={selected.visuals} />
        <Comparison details={selected} record={record} />
        {confirming ? <div className="deck-version-confirm">
          <p>Replace the saved deck with this checkpoint? The previous deck will be preserved, earlier review and export results will become stale, and Quality analysis will restart.</p>
          <div className="deck-inline">
            <Button size="sm" disabled={busy || dirty || locked || record.planVersion !== selected.planVersion} onClick={() =>
              run(() => onRestore(selected.version.id, selected.planVersion))}>Confirm restore</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancel restore</Button>
          </div>
        </div> : <Button size="sm" variant="secondary"
          disabled={busy || dirty || locked || !selected.canRestore || selected.matchesCurrent || record.planVersion !== selected.planVersion}
          onClick={() => setConfirming(true)}>Restore checkpoint</Button>}
      </>}
    </WorkspaceDialog>
  );
}

export function ExportReviewDialog({ record, dirty, onClose }) {
  const [review, setReview] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    getExportReview(record.id).then((value) => { if (!cancelled) setReview(value); })
      .catch((failure) => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [record.id, record.planVersion, record.status]);
  const current = review?.planVersion === record.planVersion;
  return (
    <WorkspaceDialog title="Export details" onClose={onClose}>
      {dirty && <p>Unsaved edits are not included in the saved revision shown here.</p>}
      {error && <Alert tone="error">{error}</Alert>}
      {!review && !error && <p role="status">Checking saved revision…</p>}
      {review && !current && <p role="status">This workspace has an older saved revision. Reload to see the current export details.</p>}
      {current && <dl className="deck-export-details">
        <dt>Saved revision</dt><dd>{review.planVersion}</dd>
        <dt>PowerPoint</dt><dd>{review.stale ? `Outdated (revision ${review.generatedPlanVersion})`
          : review.hasFile ? `Current (revision ${review.generatedPlanVersion})` : record.status === 'generating' ? 'In progress' : 'No current export'}</dd>
        <dt>Quality</dt><dd>{statusLabel(review.qualityStatus)}{review.unresolved != null && ` · ${review.unresolved} ${review.unresolved === 1 ? 'finding' : 'findings'}`}</dd>
        <dt>AI critique</dt><dd>{statusLabel(review.critiqueStatus)}</dd>
        <dt>AI refinement</dt><dd>{statusLabel(review.refinementStatus)}</dd>
        {review.artifactId && <><dt>Export artifact</dt><dd className="deck-artifact-id">{review.artifactId}</dd></>}
      </dl>}
      {current && review.hasFile && record.generation.warnings?.length > 0 && (
        <details><summary>Renderer warnings ({record.generation.warnings.length})</summary>
          <ul>{record.generation.warnings.map(({ slideNumber, message }, index) =>
            <li key={index}>{slideNumber ? `Slide ${slideNumber}: ` : ''}{message}</li>)}</ul>
        </details>
      )}
      <p>Quality and AI review are advisory. You can export a saved deck with findings or without a review.</p>
    </WorkspaceDialog>
  );
}
