import { useEffect, useRef, useState } from 'react';
import { analyzeQuality, getCritique, getQuality, requestCritique } from '../services/presentation.service.js';

export function qualityIsRunning(quality) {
  return quality?.status === 'queued' || quality?.status === 'processing';
}

export default function usePresentationQuality(presentationId, planVersion, mode = 'deterministic') {
  const [snapshot, setSnapshot] = useState(null);
  const commands = useRef(null);

  useEffect(() => {
    const ai = mode === 'critique';
    const read = ai ? getCritique : getQuality;
    const controller = new AbortController();
    const { signal } = controller;
    let quality = null;
    let requestPending = false;
    let needsCheck = true;
    let error;
    let timer;

    // Serialize reads and POSTs, and retire this entire session when its
    // presentation/version changes or the inspector closes.
    async function request(analyze = false) {
      if (signal.aborted || requestPending) return;
      if (analyze && (needsCheck || !(ai ? quality?.reviewAvailable : quality?.reanalysisAvailable) || qualityIsRunning(quality)
        || quality.presentationVersion !== planVersion)) return;

      clearTimeout(timer);
      requestPending = true;
      const publish = (fields) => {
        const received = quality;
        setSnapshot((previous) => ({
          presentationId, planVersion, quality: received, ...fields,
          previouslyAnalyzed: received
            ? ['current', 'stale'].includes(ai ? received.status : received.reportStatus)
            : previous?.presentationId === presentationId && previous.previouslyAnalyzed,
        }));
      };
      publish({ pending: analyze ? 'analyze' : 'read', error });
      try {
        const statusOnly = !analyze && qualityIsRunning(quality);
        let next;
        if (analyze) next = ai ? await requestCritique(presentationId, planVersion, signal) : await analyzeQuality(presentationId, signal);
        else next = await read(presentationId, signal, { statusOnly });
        if (signal.aborted) return;
        if (statusOnly && !qualityIsRunning(next)) next = await read(presentationId, signal);
        if (signal.aborted) return;
        if (next.presentationId !== presentationId || next.presentationVersion < planVersion) {
          throw new Error('Quality status is out of date. Check again.');
        }
        quality = next;
        needsCheck = false;
        error = undefined;
        publish({});
      } catch (failure) {
        if (signal.aborted) return;
        // A lost POST response may still have queued work. Check the
        // authoritative state before allowing another analysis request.
        needsCheck = true;
        error = failure.message;
        publish({ error });
      } finally {
        requestPending = false;
        if (!signal.aborted && !document.hidden) {
          const delay = qualityIsRunning(quality) ? (needsCheck ? 5_000 : 2_000) : 30_000;
          timer = setTimeout(refresh, delay);
        }
      }
    }

    const refresh = () => { if (!document.hidden) request(); };
    commands.current = { refresh: () => request(), analyze: () => request(true) };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    request();
    return () => {
      controller.abort();
      clearTimeout(timer);
      commands.current = null;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [presentationId, planVersion, mode]);

  const forPresentation = snapshot?.presentationId === presentationId ? snapshot : null;
  const forVersion = forPresentation?.planVersion === planVersion ? forPresentation : null;
  return {
    quality: forVersion?.quality ?? null,
    previouslyAnalyzed: forPresentation?.previouslyAnalyzed,
    pending: forVersion ? forVersion.pending : 'read',
    error: forVersion?.error,
    refresh: () => commands.current?.refresh(),
    analyze: () => commands.current?.analyze(),
  };
}
