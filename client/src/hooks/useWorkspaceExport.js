import { useEffect, useState } from 'react';
import { download, generate, get, status } from '../services/presentation.service.js';

export default function useWorkspaceExport({ record, save, syncExportRecord }) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const [requested, setRequested] = useState(null);
  const [downloadCount, setDownloadCount] = useState(0);
  const active = record.status === 'generating';
  const id = record.id;
  const planVersion = record.planVersion;

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    let timer;
    const started = Date.now();
    const check = async () => {
      try {
        const result = await status(id);
        if (cancelled) return;
        if (result.status === 'generating' && (!requested?.jobId || result.jobId === requested.jobId)) {
          setError(null);
          timer = setTimeout(check, Date.now() - started < 15_000 ? 850 : 3000);
          return;
        }
        const next = await get(id);
        if (cancelled) return;
        try {
          if (result.state === 'failed') throw new Error(result.error || 'PowerPoint generation failed.');
          if (requested) {
            if (next.planVersion !== requested.planVersion || !next.generation.hasFile || next.generation.stale
              || requested.jobId && next.generation.artifact?.jobId !== requested.jobId) {
              throw new Error('The presentation changed during export. Export the current revision to download it.');
            }
            await download(id, requested.planVersion, requested.jobId);
            if (!cancelled) setDownloadCount((count) => count + 1);
          }
          if (!cancelled) setError(null);
        } catch (failure) {
          if (!cancelled) setError(failure.message);
        }
        if (!cancelled) syncExportRecord(next, planVersion);
      } catch (failure) {
        if (!cancelled) {
          setError(failure.message);
          if (failure.status !== 404 && failure.status !== 422) {
            timer = setTimeout(check, 5000);
            return;
          }
          syncExportRecord({ ...record, plan: null }, planVersion);
        }
      }
      if (!cancelled) {
        setExporting(false);
        setRequested(null);
      }
    };
    timer = setTimeout(check, 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, id, planVersion, record, requested, syncExportRecord]);

  async function exportDeck() {
    setExporting(true);
    setError(null);
    try {
      const saved = await save();
      if (saved.generation.hasFile && !saved.generation.stale) {
        await download(id, saved.planVersion, saved.generation.artifact?.jobId);
        setDownloadCount((count) => count + 1);
        setExporting(false);
        return;
      }
      const started = await generate(id, saved.planVersion);
      setRequested({ planVersion: saved.planVersion, jobId: started.generation.jobId });
      syncExportRecord(started, saved.planVersion);
    } catch (failure) {
      setError(failure.message);
      setExporting(false);
      if ([404, 409, 503].includes(failure.status)) {
        try { syncExportRecord(await get(id), planVersion); } catch { /* Keep the original export error. */ }
      }
    }
  }

  return { exporting: exporting || active, error, exportDeck, downloadCount };
}
