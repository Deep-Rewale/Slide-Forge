import { useMemo, useState } from 'react';
import * as presentationService from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import { labelFor, kindOf } from '../../utils/fileKind.js';
import { statusMeta } from '../../utils/fileStatus.js';
import ThemeGallery, { galleryThemes } from '../presentation/ThemeGallery.jsx';

const SLIDE_MIN = 3;
const SLIDE_MAX = 30;
const SLIDE_DEFAULT = 10;

/**
 * The planning brief: pick processed source files, optionally set an
 * objective, audience and approximate slide count, then start planning.
 * The server re-validates everything — this form only fails fast.
 */
export default function PlanningForm({ projectId, files, aiLimits, onCreated, onCancel, initialTheme, initialFileIds = [], inDashboard = false }) {
  const processed = useMemo(
    () => files.filter((file) => file.processingStatus === 'processed'),
    [files],
  );
  const maxFiles = aiLimits?.maxFilesPerPlan || 10;

  const [selectedIds, setSelectedIds] = useState(() =>
    new Set(processed.filter(({ id }) => initialFileIds.includes(id)).slice(0, maxFiles).map(({ id }) => id)));
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [audience, setAudience] = useState('');
  const [slideCount, setSlideCount] = useState(SLIDE_DEFAULT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [design, setDesign] = useState(initialTheme?.version ? 'preferred' : 'standard');
  const [standardTheme, setStandardTheme] = useState(initialTheme && !initialTheme.version ? initialTheme.id : 'professional');
  const [premiumTheme, setPremiumTheme] = useState(initialTheme?.version ? initialTheme.id : 'boardroom');
  const [gallery, setGallery] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [density, setDensity] = useState('balanced');
  const [visualPreference, setVisualPreference] = useState('balanced');
  const premiumEnabled = Boolean(aiLimits?.designRecommendations);
  const unavailable = aiLimits?.configured === false;
  const designMode = premiumEnabled ? design : 'standard';
  const selectedTheme = designMode === 'automatic' ? null : designMode === 'preferred' ? premiumTheme : standardTheme;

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
    if (unavailable || submitting) return;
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
        design: designMode === 'standard' ? { mode: 'standard', standardTheme } : {
          mode: designMode,
          ...(designMode === 'preferred' && { preferredTheme: premiumTheme }),
          brief: { density, visualPreference, ...(purpose && { purpose }) },
        },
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
    <form onSubmit={handleSubmit} className="studio-planning-form" aria-busy={submitting}>
      {unavailable && (
        <p role="status" id="dashboard-planning-status" className="studio-planning-full text-sm text-ink-600">
          Planning is unavailable until an AI provider is configured. Your files are saved in the project.
        </p>
      )}
      {error ? (
        <Alert tone="error" title="Planning request rejected" className="studio-planning-full">
          {error}
        </Alert>
      ) : null}

      {/* Source file selection */}
      <fieldset className="studio-planning-sources">
        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">
          Source documents
          <span className="text-xs font-normal text-ink-400">
            {selectedIds.size} of {maxFiles} selected
          </span>
        </legend>
        <ul className="divide-y divide-ink-100 overflow-auto rounded-lg border border-ink-100">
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
                    selected ? 'bg-ember-50' : '',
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
      <fieldset className="studio-planning-brief grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-ink-900">Presentation brief</legend>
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
            className="motion-input w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300"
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
            className="motion-input w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300"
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
            className="motion-input w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-300"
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
            className="motion-input w-full rounded-lg border border-ink-200 px-3.5 py-2.5 text-sm text-ink-900"
          />
        </label>
        <fieldset className="sf-design-planning" disabled={submitting}>
          <legend className="px-1 text-sm font-semibold text-ink-900">Presentation design</legend>
          <div className="sf-design-controls">
            <label>Design mode
              <select value={designMode} onChange={(event) => setDesign(event.target.value)}>
                <option value="standard">Standard design</option>
                {premiumEnabled && <option value="automatic">Premium · Automatic AI design</option>}
                {premiumEnabled && <option value="preferred">Premium · Manual theme</option>}
              </select>
            </label>
            {designMode !== 'standard' && <>
              <label>Preferred visual density<select value={density} onChange={(event) => setDensity(event.target.value)}>
                <option value="balanced">Balanced</option><option value="concise">Spacious</option><option value="detailed">Compact</option>
              </select></label>
              <label>Composition preference<select value={visualPreference} onChange={(event) => setVisualPreference(event.target.value)}>
                <option value="balanced">Balanced</option><option value="imagery">Image-led</option><option value="typographic">Content-led</option>
              </select></label>
              <label>Design purpose<select value={purpose} onChange={(event) => setPurpose(event.target.value)}>
                <option value="">No preference</option>
                {['inform', 'decide', 'persuade', 'teach', 'showcase', 'report', 'explore'].map((value) =>
                  <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
              </select></label>
            </>}
          </div>
          <div className="sf-gallery-actions">
            <Button size="sm" variant="secondary" onClick={() => setGallery(true)}>Browse theme gallery</Button>
            <p>{selectedTheme ? `Selected: ${galleryThemes.find(({ id }) => id === selectedTheme).name}`
              : 'SlideForge selects a compatible premium theme and layout for your brief.'}</p>
          </div>
        </fieldset>
      </fieldset>
      {gallery && <ThemeGallery selected={selectedTheme} canSelect={(theme) => premiumEnabled || !theme.version}
        onClose={() => setGallery(false)} onSelect={(theme) => {
          if (theme.version) { setPremiumTheme(theme.id); setDesign('preferred'); }
          else { setStandardTheme(theme.id); setDesign('standard'); }
          setGallery(false);
        }} />}

      <div className="studio-planning-full studio-planning-actions flex flex-wrap items-center gap-3">
        <Button type="submit" loading={submitting} disabled={unavailable}
          aria-describedby={unavailable ? 'dashboard-planning-status' : undefined}>
          {submitting ? 'Starting…' : 'Plan presentation'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
          {inDashboard ? 'Back to files' : 'Cancel'}
        </Button>
      </div>
    </form>
  );
}
