import { useEffect, useState } from 'react';
import { download, generate, get, status } from '../services/presentation.service.js';

export default function useWorkspaceExport({ record, save, applyRecord }) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const [downloadVersion, setDownloadVersion] = useState(null);
  const active = record.status === 'generating';
  const id = record.id;

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    let timer;
    const started = Date.now();
    const check = async () => {
      try {
        const result = await status(id);
        if (cancelled) return;
        if (['queued', 'generating'].includes(result.state)) {
          setError(null);
          timer = setTimeout(check, Date.now() - started < 15_000 ? 850 : 3000);
          return;
        }
        const next = await get(id);
        if (cancelled) return;
        if (result.state === 'failed') throw new Error(result.error || 'PowerPoint generation failed.');
        setError(null);
        if (downloadVersion !== null) {
          if (next.planVersion !== downloadVersion || !next.generation.hasFile || next.generation.stale) {
            throw new Error('The presentation changed during export. Save and try again.');
          }
          await download(id, downloadVersion);
        }
        if (!cancelled) applyRecord(next);
      } catch (failure) {
        if (!cancelled) {
          setError(failure.message);
          try {
            const next = await get(id);
            if (cancelled) return;
            if (next.status === 'generating') {
              timer = setTimeout(check, 5000);
              return;
            }
            applyRecord(next);
          } catch {
            if (!cancelled) timer = setTimeout(check, 5000);
            return;
          }
        }
      }
      if (!cancelled) {
        setExporting(false);
        setDownloadVersion(null);
      }
    };
    timer = setTimeout(check, 500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, applyRecord, downloadVersion, id]);

  async function exportDeck() {
    setExporting(true);
    setError(null);
    try {
      const saved = await save();
      if (saved.generation.hasFile && !saved.generation.stale) {
        await download(id, saved.planVersion);
        setExporting(false);
        return;
      }
      const started = await generate(id, saved.planVersion);
      setDownloadVersion(saved.planVersion);
      applyRecord(started);
    } catch (failure) {
      setError(failure.message);
      setExporting(false);
    }
  }

  return { exporting: exporting || active, error, exportDeck };
}
