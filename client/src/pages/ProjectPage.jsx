import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import useAsync from '../hooks/useAsync.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import api from '../services/api.js';
import * as projectService from '../services/project.service.js';
import * as fileService from '../services/file.service.js';
import * as presentationService from '../services/presentation.service.js';
import Alert from '../components/ui/Alert.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import StudioIcon from '../components/ui/StudioIcon.jsx';
import TabHighlight from '../components/ui/TabHighlight.jsx';
import UploadDropzone from '../components/files/UploadDropzone.jsx';
import FileRow from '../components/files/FileRow.jsx';
import DocumentInspector from '../components/files/DocumentInspector.jsx';
import PlanningForm from '../components/planning/PlanningForm.jsx';
import PresentationCard from '../components/planning/PresentationCard.jsx';

const ACTIVE_STATUSES = new Set(['uploaded', 'processing']);
const POLL_INTERVAL_MS = 900;

export default function ProjectPage() {
  const { projectId } = useParams();
  return <ProjectWorkspace key={projectId} projectId={projectId} />;
}

function ProjectWorkspace({ projectId }) {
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
  useDocumentTitle(project?.name || 'Project');

  const filesQuery = useAsync(fetchFiles);
  const [files, setFiles] = useState([]);

  // Keep the polled copy in sync with each fresh fetch.
  useEffect(() => {
    if (filesQuery.data) setFiles(filesQuery.data);
  }, [filesQuery.data]);

  // Upload limits come from the server so client checks can never drift.
  const limitsQuery = useAsync(fetchLimits);

  const [uploadState, setUploadState] = useState({ active: false, progress: 0, label: '' });
  const [uploadError, setUploadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [inspecting, setInspecting] = useState(null);
  const [area, setArea] = useState('sources');
  const previewTitle = useRef(null);
  const inspectTrigger = useRef(null);

  // --- Presentations -------------------------------------------------------
  // Seed from the project payload, then keep in sync with planning events.
  const [presentations, setPresentations] = useState([]);
  const [planningOpen, setPlanningOpen] = useState(false);

  function startPlanning() {
    setArea('presentations');
    setPlanningOpen(true);
  }

  function inspectFile(file, trigger) {
    inspectTrigger.current = trigger;
    setInspecting(file);
  }

  function closeInspector() {
    setInspecting(null);
    // The file shelf is hidden while inspecting on narrow screens.
    requestAnimationFrame(() => inspectTrigger.current?.focus());
  }

  useEffect(() => {
    if (inspecting && window.matchMedia('(max-width: 767px)').matches) {
      previewTitle.current?.focus({ preventScroll: true });
      previewTitle.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [inspecting]);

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
    setPresentations((current) => [presentation, ...current]);
  }

  function handlePlanChanged(presentation) {
    setPresentations((current) =>
      current.map((item) => (item.id === presentation.id ? presentation : item)),
    );
  }

  function handlePlanDeleted(presentationId) {
    setPresentations((current) => current.filter((item) => item.id !== presentationId));
  }

  // --- Status polling ------------------------------------------------------
  const activeIds = files.filter((file) => ACTIVE_STATUSES.has(file.processingStatus)).map((file) => file.id);
  const activeKey = activeIds.join(',');

  useEffect(() => {
    if (!activeKey) return undefined;

    let cancelled = false;
    let timer;
    const poll = async () => {
      try {
        const updates = await Promise.all(
          activeKey.split(',').map((id) => fileService.status(id).then((status) => ({ id, status }))),
        );
        if (cancelled) return;
        setFiles((current) =>
          current.map((file) => {
            const update = updates.find((item) => item.id === file.id);
            return update ? { ...file, ...update.status } : file;
          }),
        );
      } catch {
        // A transient poll failure just retries next tick.
      } finally {
        if (!cancelled) timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };
    timer = setTimeout(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeKey]);

  // --- Upload --------------------------------------------------------------
  const handleUpload = useCallback(
    async (picked, clientError) => {
      setActionError(null);
      if (clientError) {
        setUploadError(clientError);
        return;
      }
      if (!picked?.length) return;

      setUploadError(null);
      setUploadState({
        active: true,
        progress: 0,
        label: picked.length === 1 ? picked[0].name : `${picked.length} files`,
      });

      try {
        await fileService.upload(projectId, picked, (progress) =>
          setUploadState((current) => ({ ...current, progress })),
        );
        await filesQuery.execute();
      } catch (error) {
        setUploadError(error.message);
      } finally {
        setUploadState({ active: false, progress: 0, label: '' });
      }
    },
    [projectId, filesQuery],
  );

  // --- Actions -------------------------------------------------------------
  async function handleRetry(file) {
    setActionError(null);
    try {
      await fileService.reprocess(file.id);
      await filesQuery.execute();
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function handleDelete(file) {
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
    } catch (error) {
      setActionError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  // --- Render --------------------------------------------------------------
  const processedCount = files.filter((file) => file.processingStatus === 'processed').length;
  const activeCount = files.filter((file) => ACTIVE_STATUSES.has(file.processingStatus)).length;

  return (
    <div className="studio-page studio-project">
      <div className="studio-heading">
        <div className="min-w-0">
          <p className="studio-label"><StudioIcon name="projects" size={15} /> Project workspace</p>
          <h1>
            {projectQuery.isLoading ? 'Project…' : project?.name || 'Project'}
          </h1>
          {project?.description ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-500">{project.description}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {filesQuery.isLoading ? (
            <Spinner size="sm" />
          ) : (
            <span className="text-sm text-ink-400">
              {files.length} {files.length === 1 ? 'file' : 'files'}
              {processedCount ? ` • ${processedCount} processed` : ''}
            </span>
          )}
          <Button className="studio-primary-action" disabled={!processedCount || planningOpen} onClick={startPlanning}>
            <StudioIcon name="spark" size={16} /> Plan a presentation
          </Button>
        </div>
      </div>

      {projectQuery.isError && <Alert tone="error" className="mb-3" title="Could not load the project">
        {projectQuery.error.message} <Button size="sm" variant="ghost" onClick={() => projectQuery.execute()}>Try again</Button>
      </Alert>}
      {actionError && <Alert tone="error" className="mb-3" title="Action failed">{actionError}</Alert>}
      <nav className="studio-workspace-tabs studio-segmented" aria-label="Project area">
        <button type="button" aria-pressed={area === 'sources'} onClick={() => setArea('sources')}>
          {area === 'sources' && <TabHighlight group="project-area" />}
          <StudioIcon name="file" size={16} /> Source files <span className="studio-tab-count">{files.length}</span>
        </button>
        <button type="button" aria-pressed={area === 'presentations'} onClick={() => setArea('presentations')}>
          {area === 'presentations' && <TabHighlight group="project-area" />}
          <StudioIcon name="slides" size={16} /> Presentations <span className="studio-tab-count">{presentations.length}</span>
        </button>
      </nav>

      <div className="studio-sources-layout" data-preview={Boolean(inspecting)} hidden={area !== 'sources'}>
      <div className="studio-source-bin">
      <section className="studio-ingest">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="studio-module-title mt-1">Add source files</h2>
            <p className="mt-1 text-sm text-ink-500">
              PDF, Word, Excel, CSV, PowerPoint, text and images — extracted and verified against
              their source.
            </p>
          </div>
          {activeCount ? (
            <Badge tone="ember">
              {activeCount} {activeCount === 1 ? 'file' : 'files'} processing
            </Badge>
          ) : null}
        </div>

        {uploadError ? (
          <Alert tone="error" className="mb-4" title="Upload rejected">
            {uploadError}
          </Alert>
        ) : null}

        <UploadDropzone
          limits={limitsQuery.data?.upload}
          disabled={uploadState.active}
          onFiles={handleUpload}
        >
          {uploadState.active ? (
            <div className="mt-3 w-full max-w-md" aria-live="polite">
              <div className="flex items-center justify-between text-xs font-medium text-ink-600">
                <span className="truncate" title={uploadState.label}>
                  Uploading {uploadState.label}
                </span>
                <span>{Math.round(uploadState.progress * 100)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink-100">
                <div
                   role="progressbar"
                   aria-label="File upload"
                   aria-valuenow={Math.round(uploadState.progress * 100)}
                   className="h-full rounded-full bg-ember-600 transition-[width] duration-(--motion-state) ease-(--motion-ease)"
                  style={{ width: `${Math.max(4, Math.round(uploadState.progress * 100))}%` }}
                />
              </div>
            </div>
          ) : null}
        </UploadDropzone>
      </section>

      {/* File list */}
      <section className="studio-file-list">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink-950">Source library <span className="studio-tab-count">{files.length}</span></h2>
          {activeCount ? <span className="text-xs text-ink-400">Updating…</span> : null}
        </div>

        {filesQuery.isLoading && !files.length ? (
          <Card className="p-5">
            <div className="animate-pulse space-y-3">
              <div className="h-4 w-1/3 rounded bg-ink-100" />
              <div className="h-4 w-1/2 rounded bg-ink-100" />
            </div>
          </Card>
        ) : filesQuery.isError ? (
          <Card className="flex flex-col items-center gap-4 p-8 text-center">
            <Alert tone="error" className="max-w-lg">
              {filesQuery.error.message}
            </Alert>
            <Button variant="secondary" onClick={() => filesQuery.execute()}>
              Try again
            </Button>
          </Card>
        ) : files.length === 0 ? (
          <EmptyState
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-10 w-10">
                <path d="M14 3v5h5" strokeLinejoin="round" />
                <path d="M19 8v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5Z" strokeLinejoin="round" />
              </svg>
            }
            title="No files yet"
            description="Drop a PDF, document, spreadsheet or image above to extract its structure. Each file's text, tables and source references will be listed here."
          />
        ) : (
          <div>
            <ul className="divide-y divide-ink-100">
              {files.map((file) => (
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
      <section className="studio-evidence" aria-labelledby="evidence-title">
        <header className="studio-evidence-label">
          <h2 id="evidence-title" ref={previewTitle} tabIndex={-1}><StudioIcon name="file" size={16} /> Source evidence</h2>
          <span className="studio-label">Read-only</span>
        </header>
        {inspecting ? <DocumentInspector key={inspecting.id} file={inspecting} onClose={closeInspector} />
          : <div className="studio-evidence-empty">
            <svg viewBox="0 0 160 110" fill="none" aria-hidden="true">
              <path d="M12 24h78v58H12zM24 14h78v58H24zM36 4h70l17 17v57H36zM106 4v19h17M48 30h42m-42 12h57m-57 12h29" stroke="currentColor" />
              <path d="M71 83h55m-7-7 7 7-7 7M125 83h20" stroke="currentColor" strokeDasharray="3 3" />
            </svg>
            <h3>Open a source to inspect it</h3>
            <p>Extracted text, tables, images and references appear here when you inspect a processed file.</p>
          </div>}
      </section>
      </div>

      <section className="studio-plans" hidden={area !== 'presentations'}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="studio-module-title mt-1">Presentation plan</h2>
            <p className="mt-1 text-sm text-ink-500">
              Select processed source files and let the AI draft a sourced slide outline.
            </p>
          </div>
        </div>

        {planningOpen ? (
          <Card className="studio-planning-card motion-enter mb-4 p-5">
            <PlanningForm
              projectId={projectId}
              files={files}
              aiLimits={limitsQuery.data?.ai}
              onCreated={handlePlanCreated}
              onCancel={() => setPlanningOpen(false)}
            />
          </Card>
        ) : null}

        {presentations.length === 0 && !planningOpen ? (
          <EmptyState
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-10 w-10">
                <path d="M4 5h16v11H4z" strokeLinejoin="round" />
                <path d="M12 16v3M9 21h6" strokeLinecap="round" />
              </svg>
            }
            title="No presentations yet"
            description={
              processedCount === 0
                ? 'Process at least one source file, then plan a presentation from its content.'
                : 'Plan a presentation from your processed source files — every slide keeps its source references.'
            }
            action={!processedCount && <Button variant="secondary" size="sm" onClick={() => setArea('sources')}>Open source files</Button>}
          />
        ) : (
          <div className="space-y-4">
            {presentations.map((presentation, index) => (
              <PresentationCard
                key={presentation.id}
                presentation={presentation}
                initiallyExpanded={index === 0}
                onChanged={handlePlanChanged}
                onDeleted={handlePlanDeleted}
              />
            ))}
          </div>
        )}
      </section>

    </div>
  );
}
