import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker, useBeforeUnload } from 'react-router-dom';
import { resolveTheme } from '../../../server/src/services/presentation/pptx/pptxTheme.js';
import { acceptDesignRecommendation, applyQualityFixes, applyRefinement, restoreVersion, update } from '../services/presentation.service.js';
import { AUTOSAVE_DELAY, historyReducer } from '../components/presentation/editorState.js';

function serializablePlan(plan) {
  return {
    ...plan,
    slides: plan.slides.map((slide) => ({
      ...slide,
      keyPoints: slide.keyPoints.filter((point) => point.trim()),
    })),
  };
}

export default function usePlanEditor(presentation) {
  const [history, setHistory] = useState(() => ({
    past: [], future: [], group: null,
    present: { plan: presentation.plan, theme: resolveTheme(presentation.visualStyle).id },
  }));
  const [saved, setSaved] = useState(history.present);
  const [record, setRecord] = useState(presentation);
  const [saveState, setSaveState] = useState({ pending: false, failed: null });
  const latest = useRef(history);
  const savedRef = useRef(saved);
  const recordRef = useRef(record);
  const inFlight = useRef(null);
  const reviewedEditInFlight = useRef(false);
  const [applyingReviewedEdit, setApplyingReviewedEdit] = useState(false);
  const dirty = history.present !== saved || saveState.pending;

  const applyRecord = useCallback((next) => {
    recordRef.current = next;
    setRecord(next);
  }, []);

  const save = useCallback(async () => {
    while (inFlight.current) await inFlight.current;
    if (reviewedEditInFlight.current) throw new Error('Wait for the reviewed change to finish.');
    const draft = latest.current.present;
    if (draft === savedRef.current) return recordRef.current;

    setSaveState({ pending: true, failed: null });
    const pending = update(presentation.id, {
      ...(draft.plan !== savedRef.current.plan && { presentationPlan: serializablePlan(draft.plan) }),
      ...(draft.theme !== savedRef.current.theme && { theme: draft.theme }),
      planVersion: recordRef.current.planVersion,
    }).then((next) => {
      savedRef.current = draft;
      setSaved(draft);
      applyRecord(next);
      setSaveState({ pending: false, failed: null });
      return next;
    }).catch((error) => {
      const detail = Array.isArray(error.details) ? error.details[0]?.message : null;
      setSaveState({ pending: false, failed: detail || error.message });
      throw error;
    }).finally(() => {
      inFlight.current = null;
    });
    inFlight.current = pending;
    return pending;
  }, [applyRecord, presentation.id]);

  useEffect(() => {
    if (history.present === saved || saveState.pending || saveState.failed || record.status === 'generating') return undefined;
    const timer = setTimeout(() => { save().catch(() => {}); }, AUTOSAVE_DELAY);
    return () => clearTimeout(timer);
  }, [history.present, saved, saveState, record.status, save]);

  const dispatch = useCallback((action) => {
    if (reviewedEditInFlight.current) return;
    if (action.type !== 'endGroup') setSaveState((state) => state.failed ? { ...state, failed: null } : state);
    latest.current = historyReducer(latest.current, action);
    setHistory(latest.current);
  }, []);
  const edit = useCallback((update, group) => dispatch({ type: 'edit', update, group }), [dispatch]);

  const acceptReviewedEdit = useCallback(async (planVersion, commit) => {
    const before = latest.current;
    if (reviewedEditInFlight.current || inFlight.current || before.present !== savedRef.current
      || recordRef.current.planVersion !== planVersion) {
      throw new Error('Save your changes and review the change against the current version.');
    }
    reviewedEditInFlight.current = true;
    setApplyingReviewedEdit(true);
    try {
      const result = await commit();
      const next = result.presentation;
      if (next.id !== presentation.id || next.planVersion !== planVersion + 1
        || latest.current !== before || recordRef.current.planVersion !== planVersion) {
        throw new Error('The workspace changed while applying the reviewed edit. Reload to see the saved version.');
      }
      const snapshot = { plan: next.plan, theme: resolveTheme(next.visualStyle).id };
      latest.current = historyReducer(before, { type: 'edit', update: () => snapshot });
      savedRef.current = snapshot;
      setSaved(snapshot);
      setHistory(latest.current);
      setSaveState({ pending: false, failed: null });
      applyRecord(next);
      return result;
    } finally {
      reviewedEditInFlight.current = false;
      setApplyingReviewedEdit(false);
    }
  }, [applyRecord, presentation.id]);
  const applyFixes = useCallback(async (input) => {
    const result = await acceptReviewedEdit(input.planVersion, () => applyQualityFixes(presentation.id, input));
    return result.appliedFindingIds.length;
  }, [acceptReviewedEdit, presentation.id]);
  const acceptRefinement = useCallback(({ id, planVersion }) =>
    acceptReviewedEdit(planVersion, () => applyRefinement(presentation.id, id, planVersion)),
  [acceptReviewedEdit, presentation.id]);
  const restoreCheckpoint = useCallback((id, planVersion) =>
    acceptReviewedEdit(planVersion, () => restoreVersion(presentation.id, id, planVersion)),
  [acceptReviewedEdit, presentation.id]);
  const acceptDesign = useCallback((id, planVersion) =>
    acceptReviewedEdit(planVersion, () => acceptDesignRecommendation(presentation.id, id, planVersion)),
  [acceptReviewedEdit, presentation.id]);
  const acceptComposition = useCallback((plan, planVersion) =>
    acceptReviewedEdit(planVersion, async () => ({
      presentation: await update(presentation.id, { presentationPlan: serializablePlan(plan), planVersion }),
    })), [acceptReviewedEdit, presentation.id]);

  // An export started in this editor can be superseded from another session.
  // Only adopt that revision if the current draft still matches our last save.
  const syncExportRecord = useCallback((next, expectedVersion) => {
    if (recordRef.current.planVersion !== expectedVersion || inFlight.current || reviewedEditInFlight.current) return;
    if (next.planVersion !== expectedVersion || !next.plan) {
      if (latest.current.present !== savedRef.current || !next.plan) {
        applyRecord({ ...recordRef.current, status: 'planned', generation: { ...recordRef.current.generation, hasFile: false } });
        return;
      }
      const present = { plan: next.plan, theme: resolveTheme(next.visualStyle).id };
      latest.current = { past: [], future: [], group: null, present };
      savedRef.current = present;
      setHistory(latest.current);
      setSaved(present);
    }
    applyRecord(next);
  }, [applyRecord]);

  const blocker = useBlocker(dirty);
  useBeforeUnload(useCallback((event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  }, [dirty]));

  return { history, dispatch, edit, save, record, syncExportRecord, saveState, dirty, blocker, applyFixes, acceptRefinement,
    restoreCheckpoint, acceptComposition, acceptDesign, applyingReviewedEdit };
}
