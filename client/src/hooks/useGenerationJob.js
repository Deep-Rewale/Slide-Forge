import { useEffect, useRef, useState } from 'react';
import { generate, get, status } from '../services/presentation.service.js';

function needsConfirmation(error) {
  return !error.status || error.status === 409 || error.status >= 500;
}

export default function useGenerationJob(initial, { recheck = false } = {}) {
  const [record, setRecord] = useState(initial);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [readError, setReadError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [confirmationNeeded, setConfirmationNeeded] = useState(recheck);
  const readRef = useRef(null);
  const busy = useRef(false);
  const { id, status: presentationStatus, planVersion, generation } = record;
  const { jobId } = generation;
  const active = presentationStatus === 'generating';

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, timeout: 12_000 };
    let timer;
    let reading = false;

    async function read(full = false) {
      if (reading || busy.current || controller.signal.aborted || document.hidden) return;
      clearTimeout(timer);
      reading = true;
      if (full) setChecking(true);
      try {
        const next = active && !full ? await status(id, options) : null;
        if (controller.signal.aborted) return;
        if (next?.status === 'generating' && next.jobId === jobId && next.planVersion === planVersion) {
          setRecord(current => current.generation.state === next.state && current.generation.queuedAt === next.queuedAt
            ? current : { ...current, generation: { ...current.generation, state: next.state, queuedAt: next.queuedAt } });
          const queued = Date.parse(next.queuedAt);
          timer = setTimeout(read, Number.isFinite(queued) && Date.now() - queued > 15_000 ? 2400 : 850);
        } else {
          const latest = await get(id, options);
          if (controller.signal.aborted) return;
          setRecord(latest);
          if (latest.status === 'generating' || latest.generation.hasFile) setStartError(null);
          if (latest.status === 'generating' && active && latest.generation.jobId === jobId && latest.planVersion === planVersion) {
            timer = setTimeout(read, 850);
          }
        }
        setReadError(null);
        setConfirmationNeeded(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setReadError(error);
        if (active && ![401, 403, 404].includes(error.status)) {
          timer = setTimeout(() => read(confirmationNeeded), 3000);
        }
      } finally {
        reading = false;
        if (!controller.signal.aborted) setChecking(false);
      }
    }

    const resume = () => read(confirmationNeeded);
    readRef.current = () => read(true);
    if (active || confirmationNeeded) {
      read(confirmationNeeded);
      document.addEventListener('visibilitychange', resume);
      window.addEventListener('online', resume);
    }
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      readRef.current = null;
    };
  }, [id, active, jobId, planVersion, confirmationNeeded]);

  async function start() {
    if (busy.current || active || checking || confirmationNeeded) return;
    busy.current = true;
    setStarting(true);
    setStartError(null);
    setReadError(null);
    try {
      setRecord(await generate(id, planVersion, { timeout: 20_000 }));
    } catch (error) {
      if (needsConfirmation(error)) {
        try {
          const latest = await get(id, { timeout: 12_000 });
          setRecord(latest);
          if (latest.status !== 'generating' && !latest.generation.hasFile) setStartError(error.message);
        } catch (failure) {
          setStartError('SlideForge could not confirm whether the export started.');
          setReadError(failure);
          setConfirmationNeeded(true);
        }
      } else {
        setStartError(error.message);
      }
    } finally {
      busy.current = false;
      setStarting(false);
    }
  }

  return { record, active, starting, start, startError, readError, checking, confirmationNeeded, refresh: () => readRef.current?.() };
}
