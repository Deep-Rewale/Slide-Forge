import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import * as fileService from '../../services/file.service.js';
import * as projectService from '../../services/project.service.js';
import * as presentationService from '../../services/presentation.service.js';
import formatBytes from '../../utils/formatBytes.js';
import Button from '../ui/Button.jsx';
import Alert from '../ui/Alert.jsx';
import UploadDropzone, { DEFAULT_UPLOAD_LIMITS } from '../files/UploadDropzone.jsx';
import useUploadQueue from '../files/useUploadQueue.js';
import SourceChoices, { toggleSource } from '../planning/SourceChoices.jsx';
import { Dialog, Icon } from './Controls.jsx';
import UploadPipeline from './lightswind/UploadPipeline.jsx';
import { Skeleton } from './lightswind/Skeleton.jsx';
import './creation.css';

const PlanningForm = lazy(() => import('../planning/PlanningForm.jsx'));

// Aceternity File Upload's grid and lifting tile, with the existing drop
// target and validation shared by the rest of SlideForge.
// https://ui.aceternity.com/components/file-upload
export function SourceDrop({ limits, onFiles, compact = false, disabled = false, label = 'Upload source files', instructionsBelow = false }) {
  const rules = ({ extensions, limits }) => <>{extensions}<br />
    {formatBytes(limits.maxFileSizeBytes)} per file · Up to {limits.maxFilesPerUpload} files</>;
  return <UploadDropzone limits={limits} onFiles={onFiles} disabled={disabled} label={label}
    renderPrompt={prompt => <>
      <span className="db-upload-tile" aria-hidden="true"><span><Icon name="upload" size={compact ? 20 : 24} /></span></span>
      <strong>{prompt.dragging ? 'Drop to select files' : instructionsBelow ? label : <>Drop files here or <u>browse</u></>}</strong>
      {!instructionsBelow && <small id={prompt.instructions}>{rules(prompt)}</small>}
    </>}
    renderInstructions={instructionsBelow ? prompt => <p id={prompt.instructions} className="source-upload-rules">
      Drag files here or browse to select them.<br />{rules(prompt)}
    </p> : undefined} />;
}

function ProjectFields({ name, setName, disabled, description = false }) {
  return <>
    <label className="db-field">Project name
      <input data-initial required minLength={2} maxLength={100} disabled={disabled} value={name}
        onChange={(e) => setName(e.target.value)} placeholder="Name your project" />
    </label>
    {description && <label className="db-field">Description
      <textarea name="description" maxLength={500} rows={3} disabled={disabled} placeholder="Optional" />
    </label>}
  </>;
}

export function ProjectDialog({ target, onClose, onSaved }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const type = target?.id ? 'presentation' : 'project';
  const action = target ? `Delete ${type}` : 'Create project';
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!target && name.trim().length < 2) return setError('Enter at least two characters for the project name.');
    setBusy(true);
    setError('');
    try {
      if (!target) await projectService.create({ name: name.trim(), description: event.currentTarget.description.value.trim() });
      else if (target.id) await presentationService.remove(target.id);
      else await projectService.remove(target._id);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return <Dialog title={target ? action : 'New project'} onClose={onClose} busy={busy}>
    <form className="db-form" onSubmit={submit}>
      {target ? <p>Delete <strong>{target.title || target.name}</strong>{target.id ? '' : ' and its contents'}? This cannot be undone.</p>
        : <ProjectFields name={name} setName={setName} disabled={busy} description />}
      {error && <Alert tone="error">{error}</Alert>}
      <footer>
        <Button variant="ghost" onClick={onClose} disabled={busy} data-initial={target ? true : undefined}>Cancel</Button>
        <Button type="submit" variant={target ? 'danger' : 'primary'} loading={busy}>{busy ? 'Saving…' : action}</Button>
      </footer>
    </form>
  </Dialog>;
}

const waiting = (file) => ['uploaded', 'processing'].includes(file.processingStatus);
const emptySelection = new Set();

export function CreatePresentation({ start, projects, limits, onProject, onCreated, onClose }) {
  const initialProject = start.projectId || (start.existing ? projects[0]?._id : '') || '';
  const [projectId, setProjectId] = useState(initialProject);
  const [name, setName] = useState(start.files?.[0]?.name.replace(/\.[^.]+$/, '').slice(0, 100) || '');
  const queue = useUploadQueue({ initialFiles: start.files, initialError: start.error });
  const [selections, setSelections] = useState({});
  const [planning, setPlanning] = useState(false);
  const [briefVisited, setBriefVisited] = useState(false);
  const [files, setFiles] = useState([]);
  const [refresh, setRefresh] = useState(0);
  const [checking, setChecking] = useState(Boolean(initialProject));
  const [readError, setReadError] = useState('');
  const [sourceRetryError, setSourceRetryError] = useState('');
  const [retryingSource, setRetryingSource] = useState(null);
  const sourceRetry = useRef(null);
  const [newProject, setNewProject] = useState(null);
  const stepHeading = useRef(null);
  const reduced = useReducedMotion();
  const maxPlanFiles = limits?.ai?.maxFilesPerPlan ?? 10;
  const maxBatch = limits?.upload?.maxFilesPerUpload ?? DEFAULT_UPLOAD_LIMITS.maxFilesPerUpload;
  const selected = selections[projectId] || emptySelection;
  const capacity = limits?.upload?.maxFilesPerProject;
  const projectSlots = capacity != null && !checking && !readError ? Math.max(0, capacity - files.length) : null;
  const overCapacity = projectSlots != null && queue.pending.length > projectSlots;
  const canConfigure = files.some(file => file.processingStatus === 'processed' || waiting(file));
  const options = newProject && !projects.some((p) => p._id === newProject._id) ? [newProject, ...projects] : projects;
  const projectName = options.find(project => project._id === projectId)?.name;

  useEffect(() => {
    if (!projectId || queue.running) return;
    let stopped = false;
    let polling = false;
    let timer;
    const controller = new AbortController();
    async function read() {
      try {
        const latest = await fileService.list(projectId, { signal: controller.signal, timeout: 15_000 });
        if (stopped) return;
        setFiles(latest);
        setReadError('');
        setSelections(current => {
          const ids = current[projectId];
          if (!ids) return current;
          const live = new Set(latest.map(file => file.id));
          const next = new Set([...ids].filter(id => live.has(id)));
          return next.size === ids.size ? current : { ...current, [projectId]: next };
        });
        polling = latest.some(waiting);
        if (polling) timer = setTimeout(read, 1200);
      } catch (err) {
        if (!stopped) {
          setReadError(err.message);
          if (polling) timer = setTimeout(read, 4000);
        }
      } finally {
        if (!stopped) setChecking(false);
      }
    }
    read();
    return () => { stopped = true; controller.abort(); clearTimeout(timer); };
  }, [projectId, refresh, queue.running]);

  function pick(selection, problem) {
    queue.add(selection, problem, maxBatch);
    if (!name && !projectId && selection?.length) setName(selection[0].name.replace(/\.[^.]+$/, '').slice(0, 100));
  }

  function toggle(id) {
    setSelections(current => ({ ...current, [projectId]: toggleSource(current[projectId] || emptySelection, id, maxPlanFiles) }));
  }

  async function retrySource(file) {
    if (sourceRetry.current) return;
    sourceRetry.current = file.id;
    setRetryingSource(file.id);
    setSourceRetryError('');
    try {
      const next = await fileService.reprocess(file.id);
      setFiles(current => current.map(item => item.id === next.id ? next : item));
      setRefresh(value => value + 1);
    } catch (error) {
      setSourceRetryError(error.message);
      setRefresh(value => value + 1);
    } finally {
      sourceRetry.current = null;
      setRetryingSource(null);
    }
  }

  function send(id) {
    if (checking || readError || (id == null ? overCapacity : projectSlots === 0)) return;
    if (!projectId && name.trim().length < 2) return queue.addError('Enter at least two characters for the project name.');
    return queue.upload({
      knownFiles: files,
      resolveProject: async () => {
        if (projectId) return projectId;
        const project = await projectService.create({ name: name.trim() });
        setNewProject(project);
        setProjectId(project._id);
        onProject();
        return project._id;
      },
      onSaved: (file, destination) => {
        setFiles(current => [file, ...current.filter(item => item.id !== file.id)]);
        setSelections(current => {
          const ids = current[destination] || emptySelection;
          if (ids.has(file.id) || ids.size >= maxPlanFiles) return current;
          return { ...current, [destination]: new Set([...ids, file.id]) };
        });
      },
      onSync: latest => setFiles(latest),
    }, id);
  }

  function configure() {
    setBriefVisited(true);
    setPlanning(true);
  }

  useEffect(() => {
    stepHeading.current?.closest('dialog').scrollTo(0, 0);
    stepHeading.current?.focus({ preventScroll: true });
  }, [planning]);

  const panelTransition = { duration: reduced ? 0 : .28, ease: [.2, .75, .25, 1] };
  return <Dialog title={planning ? 'Plan presentation' : 'New presentation'} className={`d3-dialog${planning ? ' d41-config' : ''}`} wide busy={queue.running} onClose={onClose}>
    <div className="d3-route" role="group" ref={stepHeading} tabIndex={-1} aria-label={planning ? 'Presentation brief' : 'Choose source files'}>
      <ol aria-label="Creation steps">
        <li aria-current={planning ? undefined : 'step'}><span>1</span> Sources</li>
        <li aria-current={planning ? 'step' : undefined}><span>2</span> Brief &amp; theme</li>
      </ol>
      {start.theme && !planning && <p>Theme: <strong>{start.theme.name}</strong></p>}
      {planning && projectName && <p>{projectName}</p>}
    </div>
    <motion.div hidden={planning} initial={false} animate={{ opacity: planning ? 0 : 1, y: planning ? 5 : 0 }} transition={panelTransition}>
      <form className="d3-source-form" onSubmit={event => { event.preventDefault(); send(); }}>
        <div className="d3-source-stage">
          <section className="d3-project-select" aria-label="Project and saved sources">
            <h3>Project</h3>
            {!!options.length && <label className="db-field">Save to
              <select aria-label="Project" value={projectId} disabled={queue.running} onChange={event => {
                const next = event.target.value;
                if (next === projectId) return;
                setProjectId(next);
                setFiles([]);
                setReadError('');
                setSourceRetryError('');
                setChecking(Boolean(next));
                queue.clearSaved();
                queue.clearError();
              }}>
                <option value="">Create a new project</option>
                {options.map(project => <option key={project._id} value={project._id}>{project.name}</option>)}
              </select>
            </label>}
            {!projectId && <ProjectFields name={name} setName={setName} disabled={queue.running} />}
            {checking && <div className="d3-file-skeletons" role="status">
              <span className="sr-only">Loading project files</span><Skeleton height="3rem" /><Skeleton height="3rem" />
            </div>}
            {readError && <Alert tone="error">{readError} <Button size="sm" variant="ghost" onClick={() => setRefresh(n => n + 1)}>Reload files</Button></Alert>}
            {projectId && !checking && <SourceChoices files={files} selected={selected} max={maxPlanFiles} onToggle={toggle}
              disabled={queue.running} />}
            {projectId && !queue.running && <Link className="d3-manage-link" to={`/projects/${projectId}`}>Manage project files <Icon name="external" size={14} /></Link>}
          </section>
          <UploadPipeline queue={queue} limit={maxBatch} projectSlots={projectSlots} onRetry={send}
            busy={checking || Boolean(readError) || projectSlots === 0}
            picker={<SourceDrop limits={limits?.upload} label="Choose files" instructionsBelow compact disabled={queue.running} onFiles={pick} />} />
        </div>
        {overCapacity && <Alert tone="error">This project can hold up to {capacity} files. Remove queued files or choose another project.</Alert>}
        <footer className="d3-actions">
          {queue.running ? <Button variant="secondary" disabled={!queue.canCancel} onClick={queue.cancel}>Cancel upload</Button> :
            <Button variant="ghost" onClick={onClose}>Cancel</Button>}
          <div>
            {queue.pending.length > 0 && <Button type="submit" variant={canConfigure ? 'secondary' : 'primary'}
              disabled={queue.running || checking || Boolean(readError) || overCapacity}>Upload files</Button>}
            {canConfigure && <Button disabled={queue.running} onClick={configure}>Continue to brief</Button>}
          </div>
        </footer>
      </form>
    </motion.div>
    {briefVisited && <motion.div className="d41-brief-pane" hidden={!planning} initial={reduced ? false : { opacity: 0, y: 5 }}
      animate={{ opacity: planning ? 1 : 0, y: planning ? 0 : 5 }} transition={panelTransition}>
      <Suspense fallback={<div role="status"><span className="sr-only">Loading brief</span><Skeleton height="12rem" /></div>}>
        <PlanningForm projectId={projectId} files={files} selectedIds={selected} onToggleSource={toggle}
          initialTheme={start.theme} inDashboard active={planning} aiLimits={limits?.ai}
          sourceStatusError={readError} onRefreshSources={() => setRefresh(value => value + 1)}
          onRetrySource={retrySource} retryingSource={retryingSource} sourceRetryError={sourceRetryError}
          onCreated={onCreated} onCancel={() => setPlanning(false)} />
      </Suspense>
    </motion.div>}
  </Dialog>;
}
