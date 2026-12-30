import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as presentationService from '../../services/presentation.service.js';
import { get as getProject } from '../../services/project.service.js';
import { galleryThemes } from '../presentation/themeCatalog.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import { Dialog, Icon } from '../dashboard/Controls.jsx';
import { ThemeImage } from '../dashboard/ThemeCards.jsx';
import { Skeleton } from '../dashboard/lightswind/Skeleton.jsx';
import SourceChoices, { toggleSource } from './SourceChoices.jsx';
import { SourceProcessing, sourceInProgress } from './ProcessingVisuals.jsx';

const ThemeGallery = lazy(() => import('../dashboard/ThemePicker.jsx'));
const ThemeViewer = lazy(() => import('../dashboard/ThemePicker.jsx').then(module => ({ default: module.ThemeViewer })));
const SLIDE_MIN = 3;
const SLIDE_MAX = 30;
const SLIDE_DEFAULT = 10;
const THEME_PURPOSES = ['inform', 'decide', 'persuade', 'teach', 'showcase', 'report', 'explore'];

export default function PlanningForm({
  projectId, files, aiLimits, onCreated, onCancel, initialTheme, initialFileIds = [], selectedIds,
  onToggleSource, inDashboard = false, active = true,
  onRetrySource, retryingSource, sourceStatusError, sourceRetryError, onRefreshSources,
}) {
  const maxFiles = aiLimits?.maxFilesPerPlan ?? 10;
  const [localSelection, setLocalSelection] = useState(() => new Set(initialFileIds.slice(0, maxFiles)));
  const savedSelection = selectedIds || localSelection;
  const selected = new Set(files.filter(file => savedSelection.has(file.id)).map(file => file.id));
  const [title, setTitle] = useState('');
  const [objective, setObjective] = useState('');
  const [audience, setAudience] = useState('');
  const [slideCount, setSlideCount] = useState(SLIDE_DEFAULT);
  const [submitting, setSubmitting] = useState(false);
  const request = useRef(false);
  const [error, setError] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [checkingRecovery, setCheckingRecovery] = useState(false);
  const [design, setDesign] = useState(initialTheme?.version ? 'preferred' : 'standard');
  const [standardTheme, setStandardTheme] = useState(initialTheme && !initialTheme.version ? initialTheme.id : 'professional');
  const [premiumTheme, setPremiumTheme] = useState(initialTheme?.version ? initialTheme.id : 'boardroom');
  const [gallery, setGallery] = useState(false);
  const [preview, setPreview] = useState(null);
  const themeTrigger = useRef(null);
  const [purpose, setPurpose] = useState('');
  const [density, setDensity] = useState('balanced');
  const [visualPreference, setVisualPreference] = useState('balanced');
  const availabilityNote = useId();
  const premiumEnabled = Boolean(aiLimits?.designRecommendations);
  const unavailable = aiLimits?.configured === false;
  const designMode = premiumEnabled ? design : 'standard';
  const selectedTheme = designMode === 'automatic' ? null : designMode === 'preferred' ? premiumTheme : standardTheme;
  const cover = galleryThemes.find(theme => theme.id === selectedTheme);
  const ready = files.filter(file => selected.has(file.id) && file.processingStatus === 'processed');
  const chosen = files.filter(file => selected.has(file.id));
  const visitedExtraction = useRef(new Set());
  const extractionOpen = chosen.some(file => sourceInProgress(file) || file.processingStatus === 'failed');
  useEffect(() => {
    if (extractionOpen) files.filter(file => savedSelection.has(file.id))
      .forEach(file => visitedExtraction.current.add(file.id));
  }, [extractionOpen, files, savedSelection]);
  const showExtraction = extractionOpen || chosen.some(file => visitedExtraction.current.has(file.id));
  const waiting = ready.length !== selected.size;
  const canSelect = theme => premiumEnabled || !theme.version;

  function selectTheme(theme) {
    if (!canSelect(theme)) return;
    if (theme.version) {
      setPremiumTheme(theme.id);
      setDesign('preferred');
    } else {
      setStandardTheme(theme.id);
      setDesign('standard');
    }
    setPreview(null);
    if (gallery) closeGallery();
  }

  function closeGallery() {
    setGallery(false);
    requestAnimationFrame(() => themeTrigger.current?.focus({ preventScroll: true }));
  }

  function openPreview(theme, role, trigger) {
    setPreview({ theme, role, trigger });
  }

  function toggleFile(fileId) {
    setError(null);
    if (onToggleSource) onToggleSource(fileId);
    else setLocalSelection(toggleSource(selected, fileId, maxFiles));
  }

  async function checkPlanning() {
    if (!recovery || checkingRecovery) return;
    setCheckingRecovery(true);
    try {
      const project = await getProject(recovery.projectId);
      const matches = (project.presentations ?? []).filter(item =>
        item.title === (recovery.title || project.name) &&
        item.sourceFiles?.length === recovery.fileIds.length &&
        recovery.fileIds.every(id => item.sourceFiles.some(file => (file.id ?? file) === id)) &&
        Date.parse(item.createdAt) >= recovery.startedAt - 15_000);
      setRecovery({ ...recovery, matches });
    } catch (caught) {
      setError(caught.message);
    } finally {
      setCheckingRecovery(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (unavailable || request.current || recovery || !ready.length || waiting || sourceStatusError) return;
    setError(null);
    request.current = true;
    setSubmitting(true);
    const attempt = { projectId, fileIds: ready.map(file => file.id), title: title.trim(), startedAt: Date.now() };
    try {
      const presentation = await presentationService.createPlan(projectId, {
        fileIds: attempt.fileIds,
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
      if (!caught.status || [502, 504].includes(caught.status)) setRecovery(attempt);
      setSubmitting(false);
      request.current = false;
    }
  }

  return <>
    <form onSubmit={handleSubmit} className="d3-planning" aria-busy={submitting}>
      <div className="d41-brief-scroll">
      {unavailable && <Alert tone="info" id={availabilityNote}>
        Planning is unavailable until an AI provider is configured. Your files are saved in the project.
      </Alert>}
      {error && <Alert tone="error" title="Could not start planning">{error}</Alert>}
      {sourceRetryError && <Alert tone="error" title="Could not retry extraction">{sourceRetryError}</Alert>}
      {recovery && <Alert tone="info" title="Check whether planning started">
        <p>The request could not be confirmed. Your brief is still here.</p>
        {recovery.matches ? recovery.matches.length > 0 ? <ul>{recovery.matches.map(item => <li key={item.id}>
          <Link className="underline" to={`/presentations/${item.id}?view=outline`}>Open {item.title}</Link>
        </li>)}</ul> : <p>No matching presentation was found. <Button size="sm" variant="secondary" onClick={() => {
          setRecovery(null);
          setError(null);
        }}>Return to brief</Button></p> : <Button size="sm" variant="secondary" loading={checkingRecovery}
          onClick={checkPlanning}>Check project presentations</Button>}
      </Alert>}

      {active && showExtraction && <SourceProcessing files={chosen} compact onRetry={onRetrySource}
        retrying={retryingSource} statusError={sourceStatusError} onRefresh={onRefreshSources} />}
      {sourceStatusError && !showExtraction && <Alert tone="error" title="Could not check source status">
        {sourceStatusError} <Button size="sm" variant="secondary" onClick={onRefreshSources}>Check status</Button>
      </Alert>}
      <div className="d3-planning-grid">
        <div className="d3-brief">
          <fieldset disabled={submitting}>
            <legend>Presentation brief</legend>
            <div className="d3-brief-fields">
              <label className="db-field d3-span"><span>Presentation title <small>Optional</small></span>
                <input value={title} maxLength={200} onChange={event => setTitle(event.target.value)} placeholder="e.g. Quarterly service review" />
              </label>
              <label className="db-field"><span>Audience <small>Optional</small></span>
                <input value={audience} maxLength={300} onChange={event => setAudience(event.target.value)} placeholder="e.g. Regional managers" />
              </label>
              <label className="db-field">Approximate slides
                <input type="number" value={slideCount} min={SLIDE_MIN} max={Math.min(SLIDE_MAX, aiLimits?.maxSlides ?? SLIDE_MAX)}
                  onChange={event => setSlideCount(event.target.value)} />
              </label>
              <label className="db-field d3-span"><span>Objective and instructions <small>Optional</small></span>
                <textarea value={objective} rows={3} maxLength={500} onChange={event => setObjective(event.target.value)}
                  placeholder="Describe what the presentation should achieve and what to emphasize." />
              </label>
            </div>
          </fieldset>
          {designMode !== 'standard' && <details open className="d3-design-options">
            <summary>Design preferences</summary>
            <fieldset aria-label="Design preferences" className="d3-brief-fields" disabled={submitting}>
              <label className="db-field">Preferred visual density
                <select value={density} onChange={event => setDensity(event.target.value)}>
                  <option value="balanced">Balanced</option><option value="concise">Spacious</option><option value="detailed">Compact</option>
                </select>
              </label>
              <label className="db-field">Composition preference
                <select value={visualPreference} onChange={event => setVisualPreference(event.target.value)}>
                  <option value="balanced">Balanced</option><option value="imagery">Image-led</option><option value="typographic">Content-led</option>
                </select>
              </label>
              <label className="db-field d3-span">Design purpose
                <select value={purpose} onChange={event => setPurpose(event.target.value)}>
                  <option value="">No preference</option>
                  {THEME_PURPOSES.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
                </select>
              </label>
            </fieldset>
          </details>}
          <SourceChoices files={files} selected={selected} onToggle={toggleFile} max={maxFiles} disabled={submitting} compact />
        </div>

        <fieldset className="d3-theme-panel" disabled={submitting}>
          <legend>Presentation design</legend>
          {cover ? <div className="d3-current-theme">
            <button type="button" className="db-theme-art" aria-label={`Preview ${cover.name}`} aria-haspopup="dialog"
              onClick={event => openPreview(cover, 'cover', event.currentTarget)}>
              <ThemeImage key={cover.id} theme={cover.id} role="cover" eager />
            </button>
            <div className="d3-current-theme-name"><strong>{cover.name}</strong><span>{cover.tier}</span></div>
          </div> : <p className="d3-auto-theme"><Icon name="theme" size={22} />SlideForge selects a theme that fits your brief.</p>}
          {premiumEnabled && <label className="db-field">Design mode
            <select value={designMode} onChange={event => setDesign(event.target.value)}>
              <option value="standard">Standard design</option>
              <option value="automatic">Premium automatic design</option>
              <option value="preferred">Premium manual theme</option>
            </select>
          </label>}
          <Button ref={themeTrigger} size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setGallery(true)}>
            Browse theme gallery
          </Button>
        </fieldset>
      </div>

      </div>
      <footer className="d3-actions">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>{inDashboard ? 'Back to files' : 'Cancel'}</Button>
        <div>
          <p className="d3-hint" role="status">{waiting ? 'Wait for selected files to process, or deselect them.' :
            ready.length ? `${ready.length} ${ready.length === 1 ? 'source' : 'sources'} ready` : 'Select a processed source to continue.'}</p>
          <Button type="submit" loading={submitting} disabled={unavailable || recovery || !ready.length || waiting || Boolean(sourceStatusError)}
            aria-describedby={unavailable ? availabilityNote : undefined}>{submitting ? 'Starting…' : 'Plan presentation'}</Button>
        </div>
      </footer>
    </form>
    {active && gallery && <Dialog title="Theme gallery" wide className="d3-theme-dialog" onClose={closeGallery}>
      <Suspense fallback={<div role="status"><span className="sr-only">Loading gallery</span><Skeleton height="15rem" /></div>}>
        <ThemeGallery embedded selected={selectedTheme} {...{ canSelect, onPreview: openPreview, onSelect: selectTheme }} />
      </Suspense>
    </Dialog>}
    {active && preview && <Suspense fallback={<Dialog title={preview.theme.name} onClose={() => setPreview(null)}>
      <div role="status"><span className="sr-only">Loading preview</span><Skeleton height="12rem" /></div>
    </Dialog>}>
      <ThemeViewer preview={preview} canSelect={canSelect} onSelect={selectTheme} onClose={() => setPreview(null)} />
    </Suspense>}
  </>;
}
