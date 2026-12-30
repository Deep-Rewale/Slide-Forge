import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import useAsync from '../hooks/useAsync.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import api from '../services/api.js';
import * as projectService from '../services/project.service.js';
import * as fileService from '../services/file.service.js';
import * as presentationService from '../services/presentation.service.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import StudioIcon from '../components/ui/StudioIcon.jsx';
import TabHighlight from '../components/ui/TabHighlight.jsx';
import WorkspaceShell from '../components/dashboard/WorkspaceShell.jsx';
import { ProjectDialog, SourceDrop } from '../components/dashboard/Creation.jsx';
import UploadPipeline from '../components/dashboard/lightswind/UploadPipeline.jsx';
import { LibraryEntry, LibrarySkeleton } from '../components/dashboard/Library.jsx';
import { Skeleton } from '../components/dashboard/lightswind/Skeleton.jsx';
import FileRow from '../components/files/FileRow.jsx';
import useUploadQueue from '../components/files/useUploadQueue.js';
import { DEFAULT_UPLOAD_LIMITS } from '../components/files/UploadDropzone.jsx';
import DocumentInspector from '../components/files/DocumentInspector.jsx';
import PlanningForm from '../components/planning/PlanningForm.jsx';
import PresentationCard from '../components/planning/PresentationCard.jsx';
import { SourceProcessing, sourceInProgress } from '../components/planning/ProcessingVisuals.jsx';
import './sourceStudio.css';

const ACTIVE_STATUSES = new Set(['uploaded', 'processing']);
const POLL_INTERVAL_MS = 900;

export default function ProjectPage() {
  const { projectId } = useParams();
  return <ProjectWorkspace key={projectId} projectId={projectId} />;
}

function ProjectWorkspace({ projectId }) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const content = useRef(null);
  const planButton = useRef(null);
  const planningTitle = useRef(null);
  const detailTitle = useRef(null);
  const detailTrigger = useRef(null);
  const fileLibraryTitle = useRef(null);
  const presentationLibraryTitle = useRef(null);
  // Stable callbacks: useAsync re-runs when its function identity changes,
  // so an inline arrow here would fetch on every render.
  const fetchProject = useCallback(() => projectService.get(projectId), [projectId]);
  const fetchFiles = useCallback(() => fileService.list(projectId), [projectId]);
  // Full health payload: upload limits for the dropzone, AI limits for planning.
  const fetchLimits = useCallback(
    () => api.get('/health').then((response) => response.data.data),
    [],
  );

  const projectQuery = useAsync(fetchProject);
  const project = projectQuery.data;
  const projectsQuery = useAsync(projectService.list);
  useDocumentTitle(project?.name || 'Project');

  const filesQuery = useAsync(fetchFiles);
  const [files, setFiles] = useState([]);

  // Keep the polled copy in sync with each fresh fetch.
  useEffect(() => {
    if (filesQuery.data) setFiles(filesQuery.data);
  }, [filesQuery.data]);

  // Upload limits come from the server so client checks can never drift.
  const limitsQuery = useAsync(fetchLimits);

  const queue = useUploadQueue();
  const maxBatch = limitsQuery.data?.upload?.maxFilesPerUpload ?? DEFAULT_UPLOAD_LIMITS.maxFilesPerUpload;
  const capacity = limitsQuery.data?.upload?.maxFilesPerProject;
  const projectSlots = capacity != null && filesQuery.data ? Math.max(0, capacity - files.length) : null;
  const [actionError, setActionError] = useState(null);
  const [sourceStatusError, setSourceStatusError] = useState(null);
  const [retryingSource, setRetryingSource] = useState(null);
  const sourceRetry = useRef(null);
  const [trackedExtraction, setTrackedExtraction] = useState([]);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [inspecting, setInspecting] = useState(null);
  const location = useLocation();
  const requestedDetails = new URLSearchParams(location.search).get('details');
  const requestedSource = new URLSearchParams(location.search).get('source');
  const openedSource = useRef(null);
  const [area, setArea] = useState(requestedDetails ? 'presentations' : 'sources');
  const [presentationsVisited, setPresentationsVisited] = useState(Boolean(requestedDetails));
  const [term, setTerm] = useState('');
  const previewTitle = useRef(null);
  const inspectTrigger = useRef(null);

  // --- Presentations -------------------------------------------------------
  // Seed from the project payload, then keep in sync with planning events.
  const [presentations, setPresentations] = useState([]);
  const [planningOpen, setPlanningOpen] = useState(false);
  const [planningFiles, setPlanningFiles] = useState([]);
  const [detailId, setDetailId] = useState(requestedDetails);
  const [deleteDeck, setDeleteDeck] = useState(null);
  const details = presentations.find(item => item.id === detailId);

  function selectArea(next) {
    setArea(next);
    if (next === 'presentations') setPresentationsVisited(true);
    setTerm('');
  }

  function startPlanning() {
    selectArea('presentations');
    if (planningOpen) return;
    setPlanningFiles(queue.rows.filter(row => row.status === 'saved' && files.some(file =>
      file.id === row.savedId && file.processingStatus !== 'failed')).map(row => row.savedId));
    setPlanningOpen(true);
  }
  function openDetails(id, trigger) {
    detailTrigger.current = trigger;
    setDetailId(id);
    if (id === detailId) detailTitle.current?.focus();
  }
  function closeDetails() {
    setDetailId(null);
    const origin = detailTrigger.current;
    (origin?.isConnected ? origin : presentationLibraryTitle.current)?.focus();
  }
  useEffect(() => {
    if (planningOpen && area === 'presentations') planningTitle.current?.focus();
  }, [area, planningOpen]);
  useEffect(() => {
    if (detailId) detailTitle.current?.focus();
  }, [details?.id]);

  function inspectFile(file, trigger) {
    inspectTrigger.current = trigger;
    setInspecting(file);
  }

  const closeInspector = useCallback(() => {
    setInspecting(null);
    const origin = inspectTrigger.current;
    (origin?.isConnected ? origin : fileLibraryTitle.current)?.focus();
  }, []);

  useEffect(() => {
    if (inspecting) {
      const title = previewTitle.current;
      const block = getComputedStyle(title).getPropertyValue('--source-inspector-scroll').trim() || 'nearest';
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block, behavior: 'instant' });
    }
  }, [inspecting]);

  useEffect(() => {
    if (!requestedSource || openedSource.current === requestedSource) return;
    const source = files.find(file => file.id === requestedSource && file.processingStatus === 'processed');
    if (!source) return;
    openedSource.current = requestedSource;
    setInspecting(source);
  }, [files, requestedSource]);

  useEffect(() => {
    if (area !== 'sources' || !inspecting) return;
    function dismissInspector(event) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
        closeInspector();
      }
    }
    window.addEventListener('keydown', dismissInspector);
    return () => window.removeEventListener('keydown', dismissInspector);
  }, [area, inspecting, closeInspector]);

  useEffect(() => {
    if (projectQuery.data?.presentations) setPresentations(projectQuery.data.presentations);
  }, [projectQuery.data]);

  // Poll presentations that are still being analyzed by the AI or rendered
  // into a PPTX by the Phase 4 generator.
  const busyKey = presentations
    .filter((item) => item.status === 'analyzing' || item.status === 'generating')
    .map((item) => item.id)
    .join(',');

  useEffect(() => {
    if (!busyKey) return undefined;

    let cancelled = false;
    let timer;
    const poll = async () => {
      try {
        const updates = await Promise.all(
          busyKey
            .split(',')
            .map((id) => presentationService.get(id).then((presentation) => ({ id, presentation }))),
        );
        if (cancelled) return;
        setPresentations((current) =>
          current.map((item) => {
            const update = updates.find((entry) => entry.id === item.id);
            return update ? update.presentation : item;
          }),
        );
      } catch {
        // A transient poll failure just retries next tick.
      } finally {
        if (!cancelled) timer = setTimeout(poll, 1200);
      }
    };
    timer = setTimeout(poll, 1200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [busyKey]);

  function handlePlanCreated(presentation) {
    setPlanningOpen(false);
    navigate(`/presentations/${presentation.id}?view=outline`, { state: { projectId } });
  }

  function handlePlanChanged(presentation) {
    setPresentations((current) =>
      current.map((item) => (item.id === presentation.id ? presentation : item)),
    );
  }

  function handlePlanDeleted(presentationId) {
    setPresentations((current) => current.filter((item) => item.id !== presentationId));
    setDetailId(current => current === presentationId ? null : current);
    requestAnimationFrame(() => presentationLibraryTitle.current?.focus());
  }

  // --- Status polling ------------------------------------------------------
  const activeIds = files.filter((file) => ACTIVE_STATUSES.has(file.processingStatus)).map((file) => file.id);
  const activeKey = activeIds.join(',');

  useEffect(() => {
    if (!activeKey) return undefined;

    let cancelled = false;
    let timer;
    const controller = new AbortController();
    const poll = async () => {
      try {
        const updates = await Promise.all(
          activeKey.split(',').map(async id => {
            const status = await fileService.status(id, { signal: controller.signal, timeout: 15_000 });
            return { id, status };
          }),
        );
        if (cancelled) return;
        setSourceStatusError(null);
        setFiles((current) =>
          current.map((file) => {
            const update = updates.find((item) => item.id === file.id);
            return update ? { ...file, ...update.status } : file;
          }),
        );
      } catch (error) {
        if (!cancelled) setSourceStatusError(error.message);
      } finally {
        if (!cancelled) timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };
    timer = setTimeout(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [activeKey]);

  function sendSources(id) {
    if (projectSlots != null && projectSlots < (id == null ? queue.pending.length : 1)) {
      queue.addError('This project has no room for the selected files. Remove a file or select fewer files.');
      return;
    }
    return queue.upload({
      resolveProject: () => projectId,
      knownFiles: files,
      onSaved: file => setFiles(current => [file, ...current.filter(item => item.id !== file.id)]),
      onSync: latest => setFiles(latest),
    }, id);
  }

  // --- Actions -------------------------------------------------------------
  async function handleRetry(file) {
    if (sourceRetry.current) return;
    sourceRetry.current = file.id;
    setRetryingSource(file.id);
    setActionError(null);
    try {
      const next = await fileService.reprocess(file.id);
      setFiles(current => current.map(item => item.id === file.id ? { ...item, ...next } : item));
      setTrackedExtraction(current => current.includes(file.id) ? current : [...current, file.id]);
    } catch (error) {
      setActionError(error.message);
      if (!error.status || error.status === 409) await refreshSourceStatus();
    } finally {
      sourceRetry.current = null;
      setRetryingSource(null);
    }
  }

  async function refreshSourceStatus() {
    const fresh = await filesQuery.execute();
    if (fresh) setSourceStatusError(null);
  }

  async function handleDelete(file) {
    if (deleting) return;
    if (!file) {
      setPendingDeleteId(null);
      return;
    }
    if (pendingDeleteId !== file.id) {
      setPendingDeleteId(file.id);
      setActionError(null);
      return;
    }

    setDeleting(true);
    setActionError(null);
    try {
      await fileService.remove(file.id);
      setPendingDeleteId(null);
      if (inspecting?.id === file.id) setInspecting(null);
      await filesQuery.execute();
      fileLibraryTitle.current?.focus({ preventScroll: true });
    } catch (error) {
      setActionError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  // --- Render --------------------------------------------------------------
  const processedCount = files.filter((file) => file.processingStatus === 'processed').length;
  const activeCount = files.filter((file) => ACTIVE_STATUSES.has(file.processingStatus)).length;

  const query = term.trim().toLowerCase();
  const visibleFiles = area === 'sources' ? files.filter(file => file.originalName.toLowerCase().includes(query)) : files;
  const visibleDecks = area === 'presentations' ? presentations.filter(deck => deck.title.toLowerCase().includes(query)) : presentations;
  const planAction = <Button ref={planButton} aria-label="Plan a presentation" aria-expanded={planningOpen && area === 'presentations'} disabled={!processedCount} onClick={() => {
    if (planningOpen && area === 'presentations') planningTitle.current?.focus();
    else startPlanning();
  }}>
    <StudioIcon name="plus" size={18} /><span>Plan<span> a presentation</span></span>
  </Button>;
  const pictureDeck = inspecting && presentations.find(deck =>
    deck.sourceFiles?.some(file => (file.id ?? file) === inspecting.id));
  const picker = <SourceDrop limits={limitsQuery.data?.upload} disabled={queue.running} compact label="Upload files" instructionsBelow
    onFiles={(picked, error) => queue.add(picked, error, maxBatch)} />;
  const savedUploads = queue.rows.some(row => row.status === 'saved');
  const extractionFiles = files.filter(file => sourceInProgress(file) || trackedExtraction.includes(file.id) ||
    queue.rows.some(row => row.savedId === file.id));
  const showExtraction = extractionFiles.some(file => sourceInProgress(file) || trackedExtraction.includes(file.id) || file.processingStatus === 'failed');
  return (
    <WorkspaceShell view="projects" projectId={projectId} projects={projectsQuery.data ?? []} contentRef={content}
      onView={view => navigate('/dashboard', { state: { library: { view } } })}
      onGallery={() => navigate('/dashboard/themes')}
      search={{ label: area === 'sources' ? 'Search source files' : 'Search project presentations', value: term, onChange: setTerm, onClear: () => setTerm('') }}
      action={planAction} modalOpen={!!deleteDeck} overlays={deleteDeck && <ProjectDialog target={deleteDeck}
        onClose={() => setDeleteDeck(null)} onSaved={() => { handlePlanDeleted(deleteDeck.id); setDeleteDeck(null); }} />}>
      <div className="source-studio">
      <nav aria-label="Project breadcrumb" className="source-breadcrumb">
        <Link to="/dashboard" state={{ library: { view: 'projects' } }}>Projects</Link><StudioIcon name="chevron" size={13} />
        <span aria-current="page">Source Studio</span>
      </nav>
      <header className="source-heading">
        <h1>{project?.name || 'Project'}</h1>
        {project?.description && <p>{project.description}</p>}
        {filesQuery.isLoading && !filesQuery.data ? <Skeleton className="source-count-loading" /> : filesQuery.data &&
          <ul aria-label="Source summary" className="source-counts">
            <li><strong>{files.length}</strong> {files.length === 1 ? 'source file' : 'source files'}</li>
            <li><strong>{processedCount}</strong> processed</li>
            {!!activeCount && <li><strong>{activeCount}</strong> processing</li>}
          </ul>}
      </header>

      {projectQuery.isError && <Alert tone="error" className="mb-3" title="Could not load the project">
        {projectQuery.error.message} <Button size="sm" variant="ghost" onClick={() => projectQuery.execute()}>Try again</Button>
      </Alert>}
      {actionError && <Alert tone="error" className="mb-3" title="Action failed">{actionError}</Alert>}
      <nav className="source-tabs studio-segmented" aria-label="Project area">
        <button type="button" aria-pressed={area === 'sources'} onClick={() => selectArea('sources')}>
          {area === 'sources' && <TabHighlight group="project-area" />}
          <StudioIcon name="file" size={16} /> Source files {filesQuery.data && <span className="studio-tab-count">{files.length}</span>}
        </button>
        <button type="button" aria-pressed={area === 'presentations'} onClick={() => selectArea('presentations')}>
          {area === 'presentations' && <TabHighlight group="project-area" />}
          <StudioIcon name="slides" size={16} /> Presentations {project && <span className="studio-tab-count">{presentations.length}</span>}
        </button>
      </nav>

      <div className="source-columns" hidden={area !== 'sources'}>
      <div className="source-collection">
      <section className="source-ingest" aria-labelledby="source-add">
        <h2 id="source-add">Add source files</h2>
        <p className="source-support">Bring in the material you want to cite in your presentation.</p>

        {!queue.rows.length && queue.error && <Alert tone="error" className="mb-4" title="Upload rejected">{queue.error}</Alert>}
        <UploadPipeline queue={queue} picker={picker} limit={maxBatch} projectSlots={projectSlots}
          compact idle={!queue.rows.length} busy={projectSlots === 0} onRetry={sendSources} />
        {!!queue.rows.length &&
          <div className="d3-actions d3-inline-actions">
            {queue.running ? <Button size="sm" variant="secondary" disabled={!queue.canCancel} onClick={queue.cancel}>Cancel upload</Button> : <>
              {savedUploads && <Button size="sm" variant="ghost" onClick={queue.clearSaved}>Clear completed</Button>}
              <div>
                {savedUploads && <Button size="sm" variant="secondary" onClick={startPlanning}>Plan with these files</Button>}
                {!!queue.pending.length && <Button size="sm" onClick={() => sendSources()}>Start upload</Button>}
              </div>
            </>}
          </div>}
      </section>

      {!queue.running && showExtraction && <SourceProcessing files={extractionFiles} fresh={area === 'sources'}
        onRetry={handleRetry} retrying={retryingSource} statusError={sourceStatusError} onRefresh={refreshSourceStatus} />}
      {/* File list */}
      <section className="source-library" aria-labelledby="source-library-title">
        <div className="source-panel-head">
          <h2 id="source-library-title" ref={fileLibraryTitle} tabIndex={-1}>Source library {filesQuery.data && <span className="studio-tab-count">{files.length}</span>}</h2>
          {activeCount ? <span className="text-xs text-ink-400">Updating…</span> : null}
        </div>

        {filesQuery.isLoading && !files.length ? (
          <div role="status" className="source-loading"><span className="sr-only">Loading source files</span>
            <Skeleton className="source-row-loading" /><Skeleton className="source-row-loading" />
          </div>
        ) : filesQuery.isError ? (
          <Card className="flex flex-col items-center gap-4 p-8 text-center">
            <Alert tone="error" className="max-w-lg">
              {filesQuery.error.message}
            </Alert>
            <Button variant="secondary" onClick={() => filesQuery.execute()}>
              Try again
            </Button>
          </Card>
        ) : visibleFiles.length === 0 ? (
          <div className="source-notice" role="status">
            <strong>{query ? 'No matching files' : 'No files yet'}</strong>
            <p>{query ? 'Try a different name or clear your search.' : 'Upload a file to see it here.'}</p>
          </div>
        ) : (
          <div>
            <ul className="source-file-rows">
              {visibleFiles.map((file) => (
                <FileRow
                  key={file.id}
                  file={file}
                  pendingDeleteId={pendingDeleteId}
                  deleting={deleting}
                  selected={inspecting?.id === file.id}
                  onInspect={inspectFile}
                  onRetry={handleRetry}
                  onDelete={handleDelete}
                />
              ))}
            </ul>
          </div>
        )}
      </section>
      </div>
      <section className="source-evidence" aria-labelledby="evidence-title">
        <header className="source-panel-head source-evidence-head">
          <h2 id="evidence-title" ref={previewTitle} tabIndex={-1}>Source evidence</h2>
          <span>Read-only</span>
        </header>
        {inspecting ? <DocumentInspector key={inspecting.id} file={inspecting} onClose={closeInspector} presentationId={pictureDeck?.id} />
          : <div className="source-evidence-empty">
            <span className="source-document-icon"><StudioIcon name="file" size={28} /></span>
            <h3>Select a source to inspect</h3>
            <p>Choose Inspect on a processed file to see its text, tables, images, and references.</p>
          </div>}
      </section>
      </div>

      <section className="source-presentations db-library db-presentations" hidden={area !== 'presentations'} aria-labelledby="source-presentations-title">
        <h2 id="source-presentations-title" ref={presentationLibraryTitle} tabIndex={-1}>Project presentations</h2>

        {planningOpen ? (
          <Card className="source-planning motion-enter">
            <h3 ref={planningTitle} tabIndex={-1}>Presentation plan</h3>
            <PlanningForm
              projectId={projectId}
              files={files}
              initialFileIds={planningFiles}
              active={area === 'presentations'}
               aiLimits={limitsQuery.data?.ai}
               onRetrySource={handleRetry} retryingSource={retryingSource}
               sourceStatusError={sourceStatusError} onRefreshSources={refreshSourceStatus}
              onCreated={handlePlanCreated}
              onCancel={() => { setPlanningOpen(false); planButton.current?.focus(); }}
            />
          </Card>
        ) : null}

        {area === 'presentations' && projectQuery.isLoading && !project &&
          <LibrarySkeleton kind="presentations" layout="grid" count={3} />}
        {presentationsVisited && !!visibleDecks.length &&
          <ul className="db-entries" data-layout="grid">
            {visibleDecks.map(item => <LibraryEntry key={item.id} item={{ ...item, project }} layout="grid" reduced={reduced}
              open={({ target }) => setDeleteDeck(target)} onDetails={trigger => openDetails(item.id, trigger)} />)}
          </ul>}
        {project && !visibleDecks.length && !planningOpen && <div className="source-notice" role="status">
          <StudioIcon name="slides" size={22} />
          <strong>{query ? 'No matching presentations' : 'No presentations yet'}</strong>
          <p>{query ? 'Try a different title or clear your search.' : 'Plan a presentation from your processed source files.'}</p>
          {!processedCount && !query && <Button variant="secondary" size="sm" onClick={() => selectArea('sources')}>Open source files</Button>}
        </div>}
        {details && <section className="source-deck-details" aria-labelledby="source-deck-title">
          <div className="source-panel-head">
            <h3 id="source-deck-title" ref={detailTitle} tabIndex={-1}>Presentation details</h3>
            <Button variant="ghost" size="sm" onClick={closeDetails}>Close details</Button>
          </div>
          <PresentationCard key={details.id} presentation={details} onChanged={handlePlanChanged} onDeleted={handlePlanDeleted} />
        </section>}
      </section>

      </div>
    </WorkspaceShell>
  );
}
