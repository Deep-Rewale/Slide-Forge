import { useMemo, useState } from 'react';
import * as presentationService from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Spinner from '../ui/Spinner.jsx';
import { labelFor, kindOf } from '../../utils/fileKind.js';
import { statusMeta } from '../../utils/fileStatus.js';

const SLIDE_MIN = 3;
const SLIDE_MAX = 30;
const SLIDE_DEFAULT = 10;

/**
 * The planning brief: pick processed source files, optionally set an
 * objective, audience and approximate slide count, then start planning.
 * The server re-validates everything — this form only fails fast.
 */
export default function PlanningForm({ projectId, files, aiLimits, onCreated, onCancel }) {
  const processed = useMemo(
    () => files.filter((file) => file.processingStatus === 'processed'),
    [files],
  );
  const maxFiles = aiLimits?.maxFilesPerPlan || 10;

  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [audience, setAudience] = useState('');
  const [slideCount, setSlideCount] = useState(SLIDE_DEFAULT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const atCap = selectedIds.size >= maxFiles;

  function toggleFile(fileId) {
    setError(null);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(fileId)) {
        next.delete(fileId);
      } else if (next.size < maxFiles) {
        next.add(fileId);
      }
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    if (selectedIds.size === 0) {
      setError('Select at least one processed source file.');
      return;
    }

    setSubmitting(true);
    try {
      const presentation = await presentationService.createPlan(projectId, {
        fileIds: [...selectedIds],
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(objective.trim() ? { objective: objective.trim() } : {}),
        ...(audience.trim() ? { audience: audience.trim() } : {}),
        slideCount: Number(slideCount) || SLIDE_DEFAULT,
      });
      onCreated(presentation);
    } catch (caught) {
      setError(caught.message);
      setSubmitting(false);
    }
  }

  if (processed.length === 0) {
    return (
      <Alert tone="info" title="No processed files yet">
        Upload files and wait for them to finish processing — only processed documents can be
        used as planning sources.
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error ? (
        <Alert tone="error" title="Planning request rejected">
          {error}
        </Alert>
      ) : null}

      {/* Source file selection */}
      <fieldset>
        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">
          Source documents
          <span className="text-xs font-normal text-ink-400">
            {selectedIds.size} of {maxFiles} selected
          </span>
        </legend>
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
          {files.map((file) => {
            const processedFile = file.processingStatus === 'processed';
            const selected = selectedIds.has(file.id);
            const disabled = !processedFile || (!selected && atCap);
            return (
              <li key={file.id}>
                <label
                  className={[
                    'flex cursor-pointer items-center gap-3 px-3.5 py-2.5',
                    disabled ? 'cursor-not-allowed opacity-60' : 'hover:bg-ink-50',
                  ].join(' ')}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-ink-300 text-ember-700 accent-ember-700"
                    checked={selected}
                    disabled={disabled}
                    onChange={() => toggleFile(file.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-900">
                      {file.originalName}
                    </span>
                    <span className="text-xs text-ink-500">{labelFor(kindOf(file.originalName))}</span>
                  </span>
                  <Badge tone={statusMeta(file.processingStatus).tone}>
                    {statusMeta(file.processingStatus).label}
                  </Badge>
                </label>
              </li>
            );
          })}
        </ul>
        {atCap ? (
          <p className="mt-1.5 text-xs text-ink-400">
            At most {maxFiles} source files per plan — deselect one to add another.
          </p>
        ) : null}
      </fieldset>

      {/* Brief */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">
            Presentation title <span className="text-ink-400">(optional)</span>
          </span>
          <input
            type="text"
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Q4 Regional Review"
            className="w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300 focus:border-ember-600 focus:outline-none focus:ring-2 focus:ring-ember-600/20"
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">
            Objective <span className="text-ink-400">(optional)</span>
          </span>
          <textarea
            value={objective}
            rows={2}
            maxLength={500}
            onChange={(event) => setObjective(event.target.value)}
            placeholder="What should this deck achieve?"
            className="w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300 focus:border-ember-600 focus:outline-none focus:ring-2 focus:ring-ember-600/20"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">
            Audience <span className="text-ink-400">(optional)</span>
          </span>
          <input
            type="text"
            value={audience}
            maxLength={300}
            onChange={(event) => setAudience(event.target.value)}
            placeholder="e.g. Sales leadership"
            className="w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300 focus:border-ember-600 focus:outline-none focus:ring-2 focus:ring-ember-600/20"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">Approximate slides</span>
          <input
            type="number"
            value={slideCount}
            min={SLIDE_MIN}
            max={Math.min(SLIDE_MAX, aiLimits?.maxSlides || SLIDE_MAX)}
            onChange={(event) => setSlideCount(event.target.value)}
            className="w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 focus:border-ember-600 focus:outline-none focus:ring-2 focus:ring-ember-600/20"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={submitting}>
          {submitting ? 'Starting…' : 'Plan presentation'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        {aiLimits && aiLimits.configured === false ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-400">
            <Spinner size="sm" /> AI provider is not configured — the server will reject planning.
          </span>
        ) : null}
      </div>
    </form>
  );
}
