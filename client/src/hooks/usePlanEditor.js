import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useBlocker, useBeforeUnload } from 'react-router-dom';
import { resolveTheme } from '../../../server/src/services/presentation/pptx/pptxTheme.js';
import { update } from '../services/presentation.service.js';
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
  const [history, updateHistory] = useReducer(historyReducer, presentation, (initial) => ({
    past: [], future: [], group: null,
    present: { plan: initial.plan, theme: resolveTheme(initial.visualStyle).id },
  }));
  const [saved, setSaved] = useState(history.present);
  const [record, setRecord] = useState(presentation);
  const [saveState, setSaveState] = useState({ pending: false, failed: null });
  const latest = useRef(history.present);
  const savedRef = useRef(saved);
  const recordRef = useRef(record);
  const inFlight = useRef(null);
  latest.current = history.present;
  const dirty = history.present !== saved || saveState.pending;

  const applyRecord = useCallback((next) => {
    recordRef.current = next;
    setRecord(next);
  }, []);

  const save = useCallback(async () => {
    while (inFlight.current) await inFlight.current;
    const draft = latest.current;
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
    if (action.type !== 'endGroup') setSaveState((state) => state.failed ? { ...state, failed: null } : state);
    updateHistory(action);
  }, []);
  const edit = useCallback((update, group) => dispatch({ type: 'edit', update, group }), [dispatch]);

  const blocker = useBlocker(dirty);
  useBeforeUnload(useCallback((event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  }, [dirty]));

  return { history, dispatch, edit, save, record, applyRecord, saveState, dirty, blocker };
}
