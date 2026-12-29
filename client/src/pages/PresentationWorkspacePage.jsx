import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import useAsync from '../hooks/useAsync.js';
import usePlanEditor from '../hooks/usePlanEditor.js';
import useSlideAsset from '../hooks/useSlideAsset.js';
import useWorkspaceExport from '../hooks/useWorkspaceExport.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { get, getPictureCatalog, restoreVersion, reviseSlide } from '../services/presentation.service.js';
import { resolveTheme } from '../../../server/src/services/presentation/pptx/pptxTheme.js';
import { resolvedCanvasItems } from '../components/presentation/ResolvedElements.jsx';
import { resolvePreview } from '../components/presentation/resolvePreview.js';
import { constrainPlacement } from '../../../server/src/services/presentation/planEditing.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import FullScreenLoader from '../components/ui/FullScreenLoader.jsx';
import WorkspaceHeader from '../components/presentation/WorkspaceHeader.jsx';
import SlideSidebar from '../components/presentation/SlideSidebar.jsx';
import SlideCanvas from '../components/presentation/SlideCanvas.jsx';
import CompositionReview from '../components/presentation/CompositionReview.jsx';
import PictureReview from '../components/presentation/PictureReview.jsx';
import DesignReview from '../components/presentation/DesignReview.jsx';
import DesignPanel from '../components/presentation/DesignPanel.jsx';
import { PicturePreviewContext } from '../components/presentation/SourcePicture.jsx';
import { pictureKey } from '../../../server/src/services/presentation/design/ownedPictures.js';
import PropertiesPanel from '../components/presentation/PropertiesPanel.jsx';
import QualityPanel from '../components/presentation/QualityPanel.jsx';
import { ExportReviewDialog, VersionHistoryDialog } from '../components/presentation/VersionHistoryDialog.jsx';
import BottomToolbar, { EditorToolbar, FIT } from '../components/presentation/BottomToolbar.jsx';
import { LAYOUTS, newSlide, replaceSlide, withSlides } from '../components/presentation/editorState.js';
import { previewLayout } from '../components/presentation/previewLayout.js';
import '../components/presentation/workspace.css';

const NUDGES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const NARROW_WORKSPACE = '(max-width: 900px)';

function UnsavedDialog({ blocker, onSave }) {
  const dialog = useRef(null);
  const keepEditing = useRef(null);
  useEffect(() => {
    if (blocker.state !== 'blocked' || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    keepEditing.current?.focus();
  }, [blocker.state]);

  if (blocker.state !== 'blocked') return null;
  return (
    <dialog ref={dialog} className="deck-dialog" aria-labelledby="deck-leave-heading"
      onCancel={(event) => { event.preventDefault(); blocker.reset(); }}>
      <h2 id="deck-leave-heading">Leave with unsaved changes?</h2>
      <p>Save the latest edits, keep editing, or leave without saving.</p>
      <div className="deck-inline">
        <Button size="sm" onClick={async () => {
          try { await onSave(); blocker.proceed(); } catch { blocker.reset(); }
        }}>Save and leave</Button>
        <Button ref={keepEditing} variant="secondary" size="sm" onClick={blocker.reset}>Keep editing</Button>
        <Button variant="ghost" size="sm" onClick={blocker.proceed}>Leave without saving</Button>
      </div>
    </dialog>
  );
}

function PresentationWorkspace({ initial }) {
  const { history, dispatch, edit, save, record, syncExportRecord, saveState, dirty, blocker,
    applyFixes, acceptRefinement, restoreCheckpoint, acceptComposition, acceptDesign, applyingReviewedEdit } = usePlanEditor(initial);
  const { exporting, error: exportError, exportDeck, downloadCount } = useWorkspaceExport({ record, save, syncExportRecord });
  const [selected, setSelected] = useState(0);
  const [element, setElement] = useState(null);
  const [panel, setPanel] = useState('content');
  const [mobilePanel, setMobilePanel] = useState(false);
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_WORKSPACE).matches);
  const canvas = useRef(null);
  const [zoom, setZoom] = useState(FIT);
  const [revising, setRevising] = useState(false);
  const [message, setMessage] = useState(null);
  const [selection, setSelection] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [pictureCatalog, setPictureCatalog] = useState(null);
  const [missingPictures, setMissingPictures] = useState(() => new Set());
  const { plan, theme: themeId } = history.present;
  const index = Math.min(selected, plan.slides.length - 1);
  const slide = plan.slides[index];
  const theme = resolveTheme(themeId);
  const asset = useSlideAsset(initial.id, slide, selection);
  const ownsPictures = plan.slides.some(({ design }) => design?.pictures);
  const reviewingPictures = dialog === 'pictures';
  useEffect(() => {
    if (!ownsPictures && !reviewingPictures) return undefined;
    const controller = new AbortController();
    getPictureCatalog(initial.id, controller.signal)
      .then((catalog) => {
        if (controller.signal.aborted) return;
        setPictureCatalog(catalog);
        setMissingPictures(new Set());
      }).catch((error) => {
        if (!controller.signal.aborted) setPictureCatalog({ error: error.message });
      });
    return () => controller.abort();
  }, [initial.id, ownsPictures, reviewingPictures]);
  const visualAssets = useMemo(() => new Map((pictureCatalog?.assets ?? []).map((asset) => {
    const key = pictureKey(asset.ref);
    return [key, missingPictures.has(key) ? { ...asset, available: false } : asset];
  })), [pictureCatalog, missingPictures]);
  const onPictureMissing = useCallback((key) => setMissingPictures((prior) =>
    prior.has(key) ? prior : new Set([...prior, key])), []);
  const pictureContext = useMemo(() => ({ id: initial.id, onMissing: onPictureMissing }), [initial.id, onPictureMissing]);
  const { scene, error: designError } = useMemo(() => resolvePreview(slide, plan, visualAssets), [slide, plan, visualAssets]);
  const slideItems = useMemo(() => {
    if (designError) return [];
    return scene ? resolvedCanvasItems(scene) : previewLayout(slide, plan, theme, asset.value);
  }, [slide, plan, theme, asset.value, scene, designError]);
  const current = slideItems.find((item) => item.kind === element && item.movable);
  const locked = exporting || revising || applyingReviewedEdit;
  const limits = record.editorLimits;
  const outdated = Boolean(record.generation.stale || dirty && record.generation.hasFile);
  useDocumentTitle(`${plan.title || 'Presentation'} · Workspace`);
  useEffect(() => {
    const media = window.matchMedia(NARROW_WORKSPACE);
    const onChange = (event) => setNarrow(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  useEffect(() => {
    if (!mobilePanel) return;
    const heading = document.getElementById('deck-panel-title');
    if (narrow) heading?.scrollIntoView({ block: 'nearest' });
    if (panel === 'quality') heading?.focus({ preventScroll: true });
  }, [mobilePanel, panel, narrow]);
  useEffect(() => {
    if (downloadCount) setFeedback({ label: 'PowerPoint download started' });
  }, [downloadCount]);
  useEffect(() => {
    if (!feedback) return undefined;
    const timeout = setTimeout(() => setFeedback(null), 2500);
    return () => clearTimeout(timeout);
  }, [feedback]);

  const selectSlide = useCallback((next) => {
    setSelected(next);
    setSelection((previous) => previous + 1);
    setElement(null);
    setMessage(null);
  }, []);

  const viewQualitySlide = (slideNumber) => {
    selectSlide(slideNumber - 1);
    if (narrow) setMobilePanel(false);
    canvas.current?.focus();
  };

  const closePanel = () => {
    setMobilePanel(false);
    if (panel === 'quality') document.getElementById('deck-quality-toggle')?.focus();
  };

  const changeSlide = (update, group) => {
    edit((draft) => ({ ...draft, plan: replaceSlide(draft.plan, index, update) }), group ? `${index}:${group}` : undefined);
  };
  const patch = (changes, group) => changeSlide((entry) => ({ ...entry, ...changes }), group);
  const placeText = (field, placement, group) => changeSlide((entry) => ({
    ...entry,
    textPlacement: placement ? { ...entry.textPlacement, [field]: placement }
      : Object.fromEntries(Object.entries(entry.textPlacement ?? {}).filter(([name]) => name !== field)),
  }), group);
  const editOrder = (slides, nextIndex) => {
    edit((draft) => ({ ...draft, plan: withSlides(draft.plan, slides) }));
    selectSlide(nextIndex);
  };
  const insert = (entry) => editOrder(plan.slides.toSpliced(index + 1, 0, entry), index + 1);
  const duplicate = () => {
    if (!slide.design) return insert({ ...slide });
    const { continuity: _continuity, material, ...design } = slide.design;
    const { page: _page, ...content } = material ?? {};
    return insert({ ...slide, design: { ...design, slideId: crypto.randomUUID(),
      ...(Object.keys(content).length && { material: content }) } });
  };
  const moveSlide = (delta) => {
    const next = index + delta;
    if (next < 0 || next >= plan.slides.length) return;
    editOrder(plan.slides.toSpliced(index, 1).toSpliced(next, 0, slide), next);
  };
  const deleteSlide = () => {
    if (plan.slides.length === 1) return;
    editOrder(plan.slides.filter((_, slot) => slot !== index), Math.min(index, plan.slides.length - 2));
  };

  const selectElement = (kind) => {
    setElement(kind);
    if (kind === 'image' && slide.design?.pictures) { setDialog('pictures'); return; }
    setPanel(kind === 'footer' ? 'sources' : 'content');
    setMobilePanel(true);
  };
  const trySave = () => save().catch(() => {});
  function historyAction(type) {
    const available = type === 'undo' ? history.past.length : history.future.length;
    if (locked || !available) return;
    setElement(null);
    setMessage(null);
    dispatch({ type });
    setFeedback({ label: type === 'undo' ? 'Change undone' : 'Change redone' });
  }

  async function revise(instruction) {
    setRevising(true);
    setMessage(null);
    try {
      const saved = await save();
      const result = await reviseSlide(record.id, slide.slideNumber, { instruction, planVersion: saved.planVersion });
      if (result.planVersion !== saved.planVersion) throw new Error('The presentation changed. Save and try again.');
      changeSlide(() => result.slide);
      setMessage('Preview updated. Use Undo to restore the previous slide.');
    } catch (failure) {
      setMessage(failure.message);
    } finally {
      setRevising(false);
    }
  }

  useEffect(() => {
    function onKey(event) {
      if (event.defaultPrevented || event.isComposing || blocker.state === 'blocked'
        || event.target instanceof Element && event.target.closest('dialog[open]')) return;
      const typing = event.target instanceof Element && Boolean(event.target.closest('input, textarea, select, [contenteditable]'));
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (modifier && !event.altKey && ['s', 'z'].includes(key)) {
        if (locked) return;
        event.preventDefault();
        if (key === 's') trySave();
        else historyAction(event.shiftKey ? 'redo' : 'undo');
        return;
      }
      if (event.key === 'Escape') setElement(null);
      if (typing || modifier || event.altKey || locked
        || event.target instanceof Element && event.target.closest('[data-quality-panel], [data-design-panel]')) return;
      if (event.key === 'Delete') {
        event.preventDefault();
        if (!element) deleteSlide();
        if (element === 'subtitle' || element === 'bodyContent') patch({ [element]: '' });
        if (element === 'keyPoints') patch({ keyPoints: [] });
      }
      if (current && NUDGES[event.key]) {
        event.preventDefault();
        const [dx, dy] = NUDGES[event.key];
        const step = event.shiftKey ? 0.04 : 0.01;
        placeText(current.kind, {
          ...constrainPlacement({ ...current.rect, x: current.rect.x + dx * step, y: current.rect.y + dy * step }, current.region),
          align: current.align,
        }, `nudge:${current.kind}`);
      } else if (!element && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        selectSlide(Math.max(0, Math.min(plan.slides.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1))));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <PicturePreviewContext.Provider value={pictureContext}>
    <main className="deck-workspace">
      <WorkspaceHeader project={record.project} title={plan.title} dirty={dirty} saveState={saveState} savingDisabled={locked} feedback={feedback}
        onFeedback={(label, icon) => setFeedback({ label, icon })}
        onVersions={() => setDialog('history')} onExportReview={() => setDialog('export')}
        exporting={exporting} exportAvailable={record.generation.hasFile && !outdated} exportStale={outdated}
        onSave={trySave} onExport={exportDeck} onUndo={() => historyAction('undo')} onRedo={() => historyAction('redo')}
        canUndo={!locked && history.past.length > 0} canRedo={!locked && history.future.length > 0}
        onTitle={(title) => edit((draft) => ({ ...draft, plan: { ...draft.plan, title } }), 'deck-title')}
        onTitleBlur={() => dispatch({ type: 'endGroup' })} />
      {(saveState.failed || exportError) && <div className="deck-notice"><Alert tone="error">
        {saveState.failed || exportError}{saveState.failed ? ' Your changes are still in the editor.' : ''}
      </Alert></div>}
      {outdated && <p className="deck-stale" role="status">PowerPoint export is outdated. Export again to include your latest changes.</p>}
      <EditorToolbar activePanel={!narrow || mobilePanel ? panel : null}
        onPanel={(key) => { setPanel(key); setMobilePanel(true); }} />
      <div className={`deck-workspace-grid${mobilePanel ? ' deck-panel-open' : ''}`}>
        <SlideSidebar slides={plan.slides} selected={index} theme={theme} max={limits.slides} disabled={locked}
          onSelect={selectSlide} onAdd={(type) => insert(newSlide(type))} onDuplicate={duplicate}
          onDelete={deleteSlide} onMove={moveSlide} />
        <section ref={canvas} tabIndex={-1} className="deck-canvas-area" aria-label="Live slide preview">
          <div className="deck-canvas-heading">
            <span><i /> LIVE PREVIEW</span><span>{LAYOUTS[slide.type] || 'Slide'} · 16:9</span>
          </div>
          <div className="deck-stage">
            <div className={`deck-zoom-frame${zoom === FIT ? ' deck-fit' : ''}`} style={zoom === FIT ? undefined : { width: `${zoom}%` }}>
               <SlideCanvas slide={slide} items={slideItems} theme={theme} scene={scene} assetState={asset.status} selected={element}
                 onSelect={locked ? undefined : selectElement} onMove={locked ? undefined : placeText} />
              {selection > 0 && <div key={selection} className="deck-slide-transition" aria-hidden="true" />}
            </div>
          </div>
          <div className="deck-canvas-caption"><span>Slide {String(slide.slideNumber).padStart(2, '0')}</span><span>{slide.title || 'Untitled slide'}</span></div>
          {designError && <Alert tone="error">{designError}</Alert>}
           {scene?.diagnostics.length > 0 && <ul role="status" className="deck-muted">
            {scene.diagnostics.map(({ code, message, slot }, index) => <li key={`${code}:${slot}:${index}`}>{message}</li>)}
           </ul>}
          <div className="deck-preview-actions">
            {scene?.comparison && <Button size="sm" variant="secondary" disabled={locked}
              onClick={() => setDialog({ kind: 'composition', plan, index, scene, version: record.planVersion })}>Review composition</Button>}
            {record.sourceFiles?.length > 0 && <Button size="sm" variant="secondary" disabled={locked}
              onClick={() => setDialog('pictures')}>Source pictures</Button>}
            <Button size="sm" variant="secondary" disabled={locked} onClick={() => setDialog('design')}>Design recommendation</Button>
          </div>
          <details className="deck-notes-preview">
            <summary>Speaker notes preview</summary>
             <p>{slide.speakerNotes || 'No speaker notes on this slide.'}</p>
             {scene?.comparison && scene.overflowNotes.map((note, n) => <p key={n}>{note}</p>)}
            <Button variant="ghost" size="sm" onClick={() => { setPanel('notes'); setMobilePanel(true); }}>Edit notes</Button>
          </details>
        </section>
        <PropertiesPanel panel={panel} slide={slide} patch={patch} onPosition={placeText}
          designPanel={(!narrow || mobilePanel) && <DesignPanel key={`${record.planVersion}:${index}`} record={record} plan={plan}
            theme={themeId} slide={slide} dirty={dirty} disabled={locked}
            onReview={(proposal) => setDialog(proposal ? { kind: 'design', proposal } : 'design')}
            onPictures={() => setDialog('pictures')} />}
          current={current} selected={element} asset={asset.value} assetState={asset.status} limits={limits}
          onRevise={revise} revising={revising} message={message} disabled={locked}
           onEndGroup={() => dispatch({ type: 'endGroup' })} onClose={closePanel}
           qualityPanel={(!narrow || mobilePanel) && <QualityPanel presentationId={record.id}
              planVersion={record.planVersion} dirty={dirty} plan={plan} theme={themeId} onViewSlide={viewQualitySlide}
              onAcceptRefinement={async (proposal) => {
                await acceptRefinement(proposal);
                selectSlide(proposal.operation.slideNumber - 1);
                setFeedback({ label: 'AI refinement applied' });
              }}
             fixesDisabled={locked} onApplyFixes={async (input) => {
               const count = await applyFixes(input);
               setFeedback({ label: count === 1 ? 'Quality fix applied' : `${count} quality fixes applied` });
             }} />} />
      </div>
      <BottomToolbar zoom={zoom} onZoom={setZoom} index={index} count={plan.slides.length} />
      {dialog === 'history' && <VersionHistoryDialog record={record} dirty={dirty} locked={locked}
        onSave={save} onClose={() => setDialog(null)} onRestore={async (id, version) => {
          await restoreCheckpoint(id, version);
          setDialog(null);
          selectSlide(0);
          setFeedback({ label: 'Checkpoint restored' });
        }} />}
      {dialog === 'export' && <ExportReviewDialog record={record} dirty={dirty} onClose={() => setDialog(null)} />}
       {dialog?.kind === 'composition' && <CompositionReview {...dialog} theme={theme} maxSlides={limits.slides} visualAssets={visualAssets}
        disabled={dirty || record.planVersion !== dialog.version || plan !== dialog.plan}
        onClose={() => setDialog(null)} onAccept={async (next, version) => {
          await acceptComposition(next, version);
          setDialog(null);
          selectSlide(dialog.index);
          setFeedback({ label: 'Composition change applied' });
         }} />}
       {reviewingPictures && <PictureReview slide={slide} plan={plan} theme={theme} catalog={pictureCatalog} assets={visualAssets}
         onClose={() => setDialog(null)} onApply={(design) => {
           patch({ design });
           setDialog(null);
           setFeedback({ label: 'Picture draft updated' });
         }} />}
        {(dialog === 'design' || dialog?.kind === 'design') && <DesignReview record={record} plan={plan} theme={theme} dirty={dirty}
          initial={dialog.proposal}
          onClose={() => setDialog(null)} onAccept={async (id, version) => {
            await acceptDesign(id, version);
            setDialog(null);
            setFeedback({ label: dialog.proposal ? 'Design change applied' : 'Design recommendation applied' });
         }} />}
       <UnsavedDialog blocker={blocker} onSave={save} />
     </main>
     </PicturePreviewContext.Provider>
  );
}

export default function PresentationWorkspacePage() {
  const { presentationId } = useParams();
  const fetchPresentation = useCallback(() => get(presentationId), [presentationId]);
  const request = useAsync(fetchPresentation);
  const presentation = request.data;
  const [showRecovery, setShowRecovery] = useState(false);
  if (request.isLoading) return <FullScreenLoader workspace label="Loading presentation workspace…" />;
  if (request.isError || !presentation?.plan) {
    return (
      <main className="deck-empty">
        <h1>Presentation workspace</h1>
        <Alert tone={request.isError ? 'error' : 'info'}>{request.error?.message || presentation?.processingError || 'This presentation does not have a plan yet.'}</Alert>
        <div className="deck-inline">
          <Link to={presentation?.project ? `/projects/${presentation.project}` : '/dashboard'}>Back to {presentation?.project ? 'project' : 'projects'}</Link>
          {presentation?.status === 'failed' && <Button size="sm" variant="secondary" onClick={() => setShowRecovery(true)}>Version history</Button>}
          <Button size="sm" variant="secondary" onClick={() => request.execute()}>Retry</Button>
        </div>
        {showRecovery && presentation && <VersionHistoryDialog record={presentation} locked={presentation.status === 'analyzing'}
          onClose={() => setShowRecovery(false)} onRestore={async (id, version) => {
            await restoreVersion(presentation.id, id, version);
            setShowRecovery(false);
            await request.execute();
          }} />}
      </main>
    );
  }
  return <PresentationWorkspace key={presentation.id} initial={presentation} />;
}
