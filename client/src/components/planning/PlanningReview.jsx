import { useEffect, useRef, useState } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
import { get, regenerate, restoreVersion, update } from '../../services/presentation.service.js';
import useDocumentTitle from '../../hooks/useDocumentTitle.js';
import Alert from '../ui/Alert.jsx';
import Button, { ButtonLink } from '../ui/Button.jsx';
import { Dialog } from '../dashboard/Controls.jsx';
import { VersionHistoryDialog } from '../presentation/VersionHistoryDialog.jsx';
import { withSlides } from '../presentation/editorState.js';
import PlanOutline from './PlanOutline.jsx';
import { PlanningActivity } from './ProcessingVisuals.jsx';
import ReviewSources from './ReviewSources.jsx';

function usePlanningRecord(initial) {
  const [record, setRecord] = useState(initial);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [revision, refresh] = useState(0);
  const handled = useRef(0);
  const active = record.status === 'analyzing';
  useEffect(() => {
    const manual = revision !== handled.current;
    if (!active && !manual) return;
    let timer;
    let pending = false;
    const controller = new AbortController();
    async function read() {
      if (pending || document.hidden || controller.signal.aborted) return;
      clearTimeout(timer);
      pending = true;
      try {
        const next = await get(initial.id, { signal: controller.signal, timeout: 15_000 });
        if (controller.signal.aborted) return;
        setRecord(next);
        setError(null);
        if (next.status === 'analyzing') timer = setTimeout(read, 1400);
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(caught.message);
        if (active && ![401, 403, 404].includes(caught.status)) timer = setTimeout(read, 4500);
      } finally {
        pending = false;
        if (!controller.signal.aborted) {
          handled.current = revision;
          setChecking(false);
        }
      }
    }
    const schedule = () => {
      clearTimeout(timer);
      if (!document.hidden) read();
    };
    // The route just loaded the record. Let that response stand until the first
    // poll unless a user explicitly asks to refresh.
    if (manual) read();
    else timer = setTimeout(read, 1400);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [initial.id, active, revision]);
  return { record, setRecord, error, checking, refresh: () => {
    setChecking(true);
    refresh(value => value + 1);
  } };
}

export default function PlanningReview({ initial, onRecord }) {
  const { record, setRecord, error, checking, refresh } = usePlanningRecord(initial);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [history, showHistory] = useState(false);
  const [draftOrder, setDraftOrder] = useState(null);
  const [orderMessage, setOrderMessage] = useState('');
  const [orderError, setOrderError] = useState(null);
  const writing = useRef(false);
  const heading = useRef(null);
  const active = record.status === 'analyzing';
  const hasOutline = !active && Boolean(record.plan?.slides?.length);
  const failed = record.status === 'failed' && !hasOutline;
  const editor = `/presentations/${record.id}`;
  const project = `/projects/${record.project}`;
  const canReorder = hasOutline && record.status !== 'generating' && record.plan.slides.length > 1;
  const order = draftOrder ?? record.plan?.slides.map((_, index) => index);
  const blocker = useBlocker(Boolean(draftOrder));
  useBeforeUnload(event => {
    if (draftOrder) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  useDocumentTitle(record.title);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { onRecord?.(record); }, [onRecord, record]);

  async function retryPlan() {
    if (writing.current || active) return;
    writing.current = true;
    setBusy(true);
    setActionError(null);
    try {
      setRecord(await regenerate(record.id));
    } catch (caught) {
      setActionError(caught.message);
      if (!caught.status || caught.status === 409) refresh();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  function reorder(next) {
    setDraftOrder(next.some((id, index) => id !== index) ? next : null);
    setOrderMessage('');
    setOrderError(null);
  }

  function moveSlide(id, delta) {
    const current = order.indexOf(id);
    const target = current + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    next.splice(current, 1);
    next.splice(target, 0, id);
    reorder(next);
    setOrderMessage(`${record.plan.slides[id].title} moved to position ${target + 1}.`);
  }

  async function saveOrder() {
    if (!draftOrder || writing.current || !canReorder) return;
    writing.current = true;
    setBusy(true);
    setOrderError(null);
    try {
      const current = await get(record.id);
      if (!current.plan || current.planVersion !== record.planVersion || ['analyzing', 'generating'].includes(current.status)) {
        setOrderError('The presentation changed or is busy. Discard the draft to check the current version.');
        return;
      }
      // Updating a plan also sets the deck name. Keep a metadata-only rename.
      const plan = { ...current.plan, title: current.title };
      const result = await update(record.id, {
        presentationPlan: withSlides(plan, draftOrder.map(id => plan.slides[id])),
        planVersion: record.planVersion,
      });
      setRecord(result);
      setDraftOrder(null);
      setOrderMessage('Slide order saved.');
    } catch (caught) {
      setOrderError(caught.message);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return <>
      <p className="sr-only" role="status">{initial.status === 'analyzing' && hasOutline ? 'The presentation outline is ready.' : ''}</p>
      <header className="d4-review-header" data-planning={active || undefined}>
        <div>
          <p className="d4-review-label">{hasOutline ? 'Presentation outline' : 'Presentation planning'}</p>
          <h1 ref={heading} tabIndex={-1}>{record.title}</h1>
          {hasOutline && <p>Organize the slides and check their sources before opening the editor.</p>}
        </div>
        {hasOutline && <ButtonLink to={editor} state={{ projectId: record.project }}>Preview &amp; Edit</ButtonLink>}
      </header>
      {actionError && <Alert tone="error" title="Could not regenerate the plan">{actionError}</Alert>}
      {error && <Alert tone="error" title="Could not check the planning status">
        {error} <Button variant="secondary" size="sm" loading={checking} onClick={refresh}>Check status</Button>
      </Alert>}
      <div className={hasOutline ? 'd4-review-grid' : active ? 'd41-focused-planning' : undefined}>
      {active ? <PlanningActivity presentation={record} statusError={error} focused /> : hasOutline ?
        <div className="d41-outline-main">
          {orderError && <Alert tone="error" title="Could not save slide order">{orderError}</Alert>}
          <PlanOutline plan={record.plan} standalone order={order} onReorder={canReorder ? reorder : undefined}
            onMove={moveSlide} disabled={busy} editor={editor} projectId={record.project} status={orderMessage}
            actions={canReorder && <div className="d41-order-actions">
              <Button size="sm" variant="ghost" data-hidden={!draftOrder || undefined} disabled={!draftOrder || busy} onClick={() => {
                setDraftOrder(null);
                setOrderMessage('');
                setOrderError(null);
                if (orderError) refresh();
              }}>Discard changes</Button>
              <Button size="sm" variant="secondary" loading={busy} disabled={!draftOrder} onClick={saveOrder}>Save order</Button>
            </div>} />
        </div> : <div className="d4-stage d4-recovery">
          <Alert tone={failed ? 'error' : 'info'} title={failed ? 'Planning failed' : 'No outline is available'}>
            {record.processingError || (failed ? 'SlideForge could not plan this presentation.' : 'There is no saved outline for this presentation yet.')}
          </Alert>
          <p>{failed ? 'Your files and brief are still saved. Retry planning or open version history to recover an earlier outline.' : 'Check for an updated status or return to the project.'}</p>
          <div className="d4-review-actions">
            {failed ? <Button loading={busy} disabled={checking} onClick={retryPlan}>Retry planning</Button>
              : <Button variant="secondary" loading={checking} onClick={refresh}>Check status</Button>}
            {failed && <Button variant="secondary" onClick={() => showHistory(true)}>Version history</Button>}
          </div>
        </div>}
      <div className={hasOutline ? 'd41-review-rail' : undefined}>
        <ReviewSources files={record.sourceFiles} project={project} compact={active} />
        {hasOutline && <ButtonLink to={`${editor}?view=export`} variant="secondary" state={{ projectId: record.project }}>
          {record.status === 'generating' ? 'View generation status' : record.generation?.hasFile ? 'View PowerPoint' : 'Review & generate PowerPoint'}
        </ButtonLink>}
      </div>
      </div>
      {history && <VersionHistoryDialog record={record} locked={active} onClose={() => showHistory(false)}
        onRestore={async (id, version) => {
          const restored = await restoreVersion(record.id, id, version);
          if (restored?.plan) setRecord(restored);
          else refresh();
          showHistory(false);
        }} />}
      {blocker.state === 'blocked' && <Dialog title="Unsaved slide order" onClose={() => blocker.reset()}>
        <p>{busy ? 'Wait for the slide order to finish saving.' : draftOrder
          ? 'Save the new order before leaving, or discard it to continue.' : 'The slide order was saved. You can leave this page.'}</p>
        <div className="d4-review-actions">
          <Button data-initial onClick={() => blocker.reset()}>Keep editing</Button>
          <Button variant="secondary" disabled={busy} onClick={() => blocker.proceed()}>
            {draftOrder ? 'Discard and leave' : 'Leave'}
          </Button>
        </div>
      </Dialog>}
  </>;
}
