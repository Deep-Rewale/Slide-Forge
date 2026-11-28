import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import useAsync from '../hooks/useAsync.js';
import usePlanEditor from '../hooks/usePlanEditor.js';
import useSlideAsset from '../hooks/useSlideAsset.js';
import useWorkspaceExport from '../hooks/useWorkspaceExport.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { get, reviseSlide } from '../services/presentation.service.js';
import { resolveTheme } from '../../../server/src/services/presentation/pptx/pptxTheme.js';
import { constrainBox } from '../../../server/src/services/presentation/planEditing.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import FullScreenLoader from '../components/ui/FullScreenLoader.jsx';
import WorkspaceHeader from '../components/presentation/WorkspaceHeader.jsx';
import SlideSidebar from '../components/presentation/SlideSidebar.jsx';
import SlideCanvas from '../components/presentation/SlideCanvas.jsx';
import PropertiesPanel from '../components/presentation/PropertiesPanel.jsx';
import BottomToolbar, { FIT } from '../components/presentation/BottomToolbar.jsx';
import { LAYOUTS, newSlide, replaceSlide, withSlides } from '../components/presentation/editorState.js';
import { previewLayout } from '../components/presentation/previewLayout.js';
import '../components/presentation/workspace.css';

const NUDGES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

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
  const { history, dispatch, edit, save, record, applyRecord, saveState, dirty, blocker } = usePlanEditor(initial);
  const { exporting, error: exportError, exportDeck } = useWorkspaceExport({ record, save, applyRecord });
  const [selected, setSelected] = useState(0);
  const [element, setElement] = useState(null);
  const [panel, setPanel] = useState('content');
  const [mobilePanel, setMobilePanel] = useState(false);
  const [zoom, setZoom] = useState(FIT);
  const [revising, setRevising] = useState(false);
  const [message, setMessage] = useState(null);
  const [selection, setSelection] = useState(0);
  const { plan, theme: themeId } = history.present;
  const index = Math.min(selected, plan.slides.length - 1);
  const slide = plan.slides[index];
  const theme = resolveTheme(themeId);
  const asset = useSlideAsset(initial.id, slide, selection);
  const slideItems = useMemo(() => previewLayout(slide, plan, theme, asset.value), [slide, plan, theme, asset.value]);
  const current = slideItems.find((item) => item.kind === element && item.movable);
  const locked = exporting || revising;
  const limits = record.editorLimits;
  const outdated = Boolean(record.generation.stale || dirty && record.generation.hasFile);
  useDocumentTitle(`${plan.title || 'Presentation'} · Workspace`);
  useEffect(() => {
    if (mobilePanel && window.matchMedia('(max-width: 900px)').matches) {
      document.getElementById('deck-panel-title')?.scrollIntoView({ block: 'nearest' });
    }
  }, [mobilePanel, panel]);

  const selectSlide = useCallback((next) => {
    setSelected(next);
    setSelection((previous) => previous + 1);
    setElement(null);
    setMessage(null);
  }, []);

  const changeSlide = (update, group) => {
    edit((draft) => ({ ...draft, plan: replaceSlide(draft.plan, index, update) }), group ? `${index}:${group}` : undefined);
  };
  const patch = (changes, group) => changeSlide((entry) => ({ ...entry, ...changes }), group);
  const placeText = (field, placement, group) => changeSlide((entry) => ({
    ...entry,
    textPlacement: { ...entry.textPlacement, [field]: placement },
  }), group);
  const editOrder = (slides, nextIndex) => {
    edit((draft) => ({ ...draft, plan: withSlides(draft.plan, slides) }));
    selectSlide(nextIndex);
  };
  const insert = (entry) => editOrder(plan.slides.toSpliced(index + 1, 0, entry), index + 1);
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
    setPanel(kind === 'footer' ? 'sources' : 'content');
    setMobilePanel(true);
  };
  const trySave = () => save().catch(() => {});
  function historyAction(type) {
    setElement(null);
    setMessage(null);
    dispatch({ type });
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
      if (event.defaultPrevented || event.isComposing || blocker.state === 'blocked') return;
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
      if (typing || modifier || event.altKey || locked) return;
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
          ...constrainBox({ ...current.rect, x: current.rect.x + dx * step, y: current.rect.y + dy * step }),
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
    <main className="deck-workspace">
      <WorkspaceHeader project={record.project} title={plan.title} dirty={dirty} saveState={saveState} savingDisabled={locked}
        exporting={exporting} exportAvailable={record.generation.hasFile && !outdated} exportStale={outdated}
        onSave={trySave} onExport={exportDeck} onUndo={() => historyAction('undo')} onRedo={() => historyAction('redo')}
        canUndo={!locked && history.past.length > 0} canRedo={!locked && history.future.length > 0}
        onTitle={(title) => edit((draft) => ({ ...draft, plan: { ...draft.plan, title } }), 'deck-title')}
        onTitleBlur={() => dispatch({ type: 'endGroup' })} />
      {(saveState.failed || exportError) && <div className="deck-notice"><Alert tone="error">
        {saveState.failed || exportError}{saveState.failed ? ' Your changes are still in the editor.' : ''}
      </Alert></div>}
      {outdated && <p className="deck-stale" role="status">PowerPoint export is outdated. Export again to include your latest changes.</p>}
      <div className={`deck-workspace-grid${mobilePanel ? ' deck-panel-open' : ''}`}>
        <SlideSidebar slides={plan.slides} selected={index} theme={theme} max={limits.slides} disabled={locked}
          onSelect={selectSlide} onAdd={(type) => insert(newSlide(type))} onDuplicate={() => insert({ ...slide })}
          onDelete={deleteSlide} onMove={moveSlide} />
        <section className="deck-canvas-area" aria-label="Live slide preview">
          <div className="deck-canvas-heading">
            <span><i /> LIVE PREVIEW</span><span>{LAYOUTS[slide.type] || 'Slide'} · 16:9</span>
          </div>
          <div className="deck-stage">
            <div className={`deck-zoom-frame${zoom === FIT ? ' deck-fit' : ''}`} style={zoom === FIT ? undefined : { width: `${zoom}%` }}>
              <SlideCanvas slide={slide} items={slideItems} theme={theme} assetState={asset.status} selected={element}
                onSelect={locked ? undefined : selectElement} onMove={locked ? undefined : placeText} />
            </div>
          </div>
          <div className="deck-canvas-caption"><span>Slide {String(slide.slideNumber).padStart(2, '0')}</span><span>{slide.title || 'Untitled slide'}</span></div>
        </section>
        <PropertiesPanel panel={panel} slide={slide} theme={themeId} patch={patch} onPosition={placeText}
          onTheme={(value) => edit((draft) => draft.theme === value ? draft : { ...draft, theme: value })}
          current={current} selected={element} asset={asset.value} assetState={asset.status} limits={limits}
          onRevise={revise} revising={revising} message={message} disabled={locked}
          onEndGroup={() => dispatch({ type: 'endGroup' })} onClose={() => setMobilePanel(false)} />
      </div>
      <BottomToolbar panel={panel} onPanel={(key) => { setPanel(key); setMobilePanel(true); }}
        zoom={zoom} onZoom={setZoom} index={index} count={plan.slides.length} />
      <UnsavedDialog blocker={blocker} onSave={save} />
    </main>
  );
}

export default function PresentationWorkspacePage() {
  const { presentationId } = useParams();
  const fetchPresentation = useCallback(() => get(presentationId), [presentationId]);
  const request = useAsync(fetchPresentation);
  const presentation = request.data;
  if (request.isLoading) return <FullScreenLoader label="Loading presentation workspace…" />;
  if (request.isError || !presentation?.plan) {
    return (
      <main className="deck-empty">
        <h1>Presentation workspace</h1>
        <Alert tone={request.isError ? 'error' : 'info'}>{request.error?.message || presentation?.processingError || 'This presentation does not have a plan yet.'}</Alert>
        <div className="deck-inline">
          <Link to={presentation?.project ? `/projects/${presentation.project}` : '/dashboard'}>Back to {presentation?.project ? 'project' : 'projects'}</Link>
          <Button size="sm" variant="secondary" onClick={() => request.execute()}>Retry</Button>
        </div>
      </main>
    );
  }
  return <PresentationWorkspace key={presentation.id} initial={presentation} />;
}
