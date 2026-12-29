import { useEffect, useRef, useState } from 'react';
import { getRefinement, rejectRefinement, requestRefinement } from '../services/presentation.service.js';

export const refinementIsRunning = (latest) => latest?.status === 'queued' || latest?.status === 'processing';

export default function useRefinement(presentationId, planVersion, critiqueAnalyzedAt, enabled) {
  const [snapshot, setSnapshot] = useState(null);
  const commands = useRef(null);
  const key = enabled ? `${presentationId}:${planVersion}:${critiqueAnalyzedAt}` : null;

  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let timer;
    let latest;
    let state;
    let activeRequest;
    let activeAction;
    let recheck = false;
    const refresh = () => { if (!document.hidden) run(); };

    async function run(action, target) {
      if (signal.aborted) return;
      if (activeRequest) {
        if (!action) {
          recheck = true;
          return false;
        }
        if (activeAction) return false;
        await activeRequest;
        return run(action, target);
      }
      let done;
      activeRequest = new Promise((resolve) => { done = resolve; });
      activeAction = action;
      clearTimeout(timer);
      const pending = action ?? null;
      if (action) setSnapshot({ key, data: state, pending, error: null });
      try {
        if (action === 'request') {
          const result = await requestRefinement(presentationId, { planVersion, critiqueAnalyzedAt, findingId: target }, signal);
          state = { ...state, ...result };
        } else if (action === 'reject') {
          await rejectRefinement(presentationId, target, planVersion, signal);
          state = await getRefinement(presentationId, signal);
        } else if (refinementIsRunning(latest)) {
          const update = await getRefinement(presentationId, signal, latest.id, true);
          state = refinementIsRunning(update.latest) ? { ...state, ...update } : await getRefinement(presentationId, signal);
        } else {
          state = await getRefinement(presentationId, signal);
        }
        if (!signal.aborted) {
          latest = state.latest;
          setSnapshot({ key, data: state, pending: null, error: null });
        }
        return !signal.aborted;
      } catch (error) {
        if (!signal.aborted) {
          latest = null;
          setSnapshot({ key, data: state && { ...state, latest: null }, pending: null, error: error.message });
        }
      } finally {
        activeRequest = null;
        activeAction = null;
        done();
        if (!signal.aborted && !document.hidden) {
          if (recheck) {
            recheck = false;
            refresh();
          } else {
            const delay = refinementIsRunning(latest) ? 2_000 : latest?.status === 'ready' ? 8_000 : 30_000;
            timer = setTimeout(refresh, delay);
          }
        }
      }
    }
    commands.current = { run, refresh: () => run() };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    run();
    return () => {
      controller.abort();
      commands.current = null;
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [key, presentationId, planVersion, critiqueAnalyzedAt]);

  const current = snapshot?.key === key && snapshot;
  return {
    data: current?.data, pending: current?.pending, error: current?.error,
    request: (id) => commands.current?.run('request', id),
    reject: (id) => commands.current?.run('reject', id),
    refresh: () => commands.current?.refresh(),
  };
}
