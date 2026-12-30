import { useEffect, useRef, useState } from 'react';
import * as fileService from '../../services/file.service.js';

const canSend = row => ['selected', 'failed', 'canceled'].includes(row.status);
const sameSelection = (row, file) =>
  row.file && row.name === file.name && row.size === file.size && row.file.lastModified === file.lastModified;

function newRow(file, id) {
  return { id, file, name: file.name, size: file.size, status: 'selected', progress: 0 };
}

/**
 * Ship each row through the existing multipart endpoint once per attempt.
 * The browser can report real per-file progress, and a rejected file does not
 * discard files the server already accepted. Serialize writes to one project.
 */
export default function useUploadQueue({ initialFiles = [], initialError = '' } = {}) {
  const nextId = useRef(initialFiles.length);
  const job = useRef(null);
  const [transfer, setTransfer] = useState(() => ({
    rows: initialFiles.map((file, index) => newRow(file, index)),
    error: initialError,
  }));
  const [running, setRunning] = useState(false);

  useEffect(() => () => {
    job.current?.controller.abort();
    job.current = null;
  }, []);

  function clearError() {
    setTransfer(current => ({ ...current, error: '' }));
  }

  function add(files, error, limit) {
    if (job.current) return;
    const additions = (files || []).map(file => newRow(file, nextId.current++));
    setTransfer(current => {
      if (error) return { ...current, error };
      const fresh = additions.filter(row => !current.rows.some(existing => sameSelection(existing, row.file)));
      if (current.rows.filter(row => row.status !== 'saved').length + fresh.length > limit) {
        return { ...current, error: `Select up to ${limit} files at once.` };
      }
      return { rows: [...current.rows, ...fresh], error: '' };
    });
  }

  function remove(id) {
    if (!job.current) setTransfer(current => ({
      rows: current.rows.filter(row => row.id !== id),
      error: '',
    }));
  }

  function clearSaved() {
    if (!job.current) setTransfer(current => ({ ...current, rows: current.rows.filter(row => row.status !== 'saved') }));
  }

  async function upload({ resolveProject, knownFiles, onSaved, onSync }, id) {
    const pending = transfer.rows.filter(row => canSend(row) && (id == null || row.id === id));
    if (job.current || !pending.length) return;

    const controller = new AbortController();
    const run = { controller, confirming: false };
    job.current = run;
    setRunning(true);
    clearError();
    const current = () => job.current === run;
    const update = (row, patch) => {
      if (current()) setTransfer(previous => ({
        ...previous,
        rows: previous.rows.map(item => item.id === row.id ? { ...item, ...patch } : item),
      }));
    };

    try {
      const destination = await resolveProject();
      const knownIds = new Set(knownFiles.map(file => file.id));
      const recordSaved = (row, file) => {
        if (!current()) return;
        knownIds.add(file.id);
        update(row, { status: 'saved', progress: 1, file: null, savedId: file.id, projectId: destination });
        onSaved(file, destination);
      };
      for (const row of pending) {
        if (controller.signal.aborted) break;
        let progress = null;
        update(row, { status: 'uploading', message: '', progress });
        try {
          const [file] = await fileService.upload(destination, [row.file], fraction => {
            if (controller.signal.aborted || !current()) return;
            if (fraction == null && progress != null) return;
            progress = fraction == null ? null : Math.max(progress || 0, fraction);
            run.confirming = progress === 1;
            update(row, { progress, status: run.confirming ? 'confirming' : 'uploading' });
          }, controller.signal);
          recordSaved(row, file);
        } catch (error) {
          if (!current()) break;
          const canceled = controller.signal.aborted;
          // A limit/validation rejection from SlideForge was not stored.
          if (!canceled && error.status >= 400 && error.status < 500 && error.status !== 408) {
            update(row, { status: 'failed', progress: 0, message: error.message });
            if ([401, 403, 409, 429].includes(error.status)) break;
            continue;
          }
          // A lost response can occur after the bytes were accepted. Look for
          // the new matching record before offering another send.
          run.confirming = true;
          update(row, { status: 'confirming' });
          const latest = await fileService.list(destination).catch(() => null);
          if (!current()) break;
          const matches = latest?.filter(file => !knownIds.has(file.id) &&
            file.originalName === row.name && file.size === row.size) ?? [];
          if (latest) onSync(latest, destination);
          if (matches.length === 1) {
            recordSaved(row, matches[0]);
          } else if (canceled && progress != null && progress < 1 && latest && matches.length === 0) {
            update(row, { status: 'canceled', progress: 0, message: 'Transfer canceled. Retry to send this file again.' });
          } else {
            update(row, { status: 'unconfirmed', progress: 0,
              message: 'Could not confirm that this file was saved. Check the project files before uploading it again.' });
          }
          // Stop sending more files when the connection or destination is uncertain.
          if (matches.length !== 1) break;
        } finally {
          run.confirming = false;
        }
      }
    } catch (error) {
      if (current()) addError(error.message);
    } finally {
      if (current()) {
        job.current = null;
        setRunning(false);
      }
    }
  }

  function addError(error) {
    setTransfer(current => ({ ...current, error }));
  }

  return {
    ...transfer, running, remaining: transfer.rows.filter(row => row.status !== 'saved').length,
    canCancel: running && !job.current?.confirming,
    pending: transfer.rows.filter(canSend),
    add, remove, clearSaved, clearError, addError, upload,
    cancel: () => { if (job.current && !job.current.confirming) job.current.controller.abort(); },
  };
}
