import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as fileService from '../../services/file.service.js';
import * as projectService from '../../services/project.service.js';
import * as presentationService from '../../services/presentation.service.js';
import formatBytes from '../../utils/formatBytes.js';
import { statusMeta } from '../../utils/fileStatus.js';
import Button from '../ui/Button.jsx';
import Alert from '../ui/Alert.jsx';
import UploadDropzone from '../files/UploadDropzone.jsx';
import { Dialog, Icon, IconButton } from './Controls.jsx';

const PlanningForm = lazy(() => import('../planning/PlanningForm.jsx'));

// The upload illustration echoes the fanned sheets on the homepage.
function Sheets() {
  return <svg className="db-sheets" viewBox="0 0 154 89" aria-hidden="true" fill="none">
    <g transform="rotate(-16 58 77)">
      <rect x="30" y="10" width="51" height="65" rx="4" fill="white" stroke="#b3b3b3" />
      <path d="M38 21h17" stroke="#222" strokeWidth="3" />
      <path d="M38 29h30M38 34h30M38 39h24M38 49h31M38 54h26M38 59h29" stroke="#bbb" strokeWidth="2" />
    </g>
    <g transform="rotate(14 94 76)">
      <rect x="72" y="8" width="53" height="66" rx="4" fill="white" stroke="#b3b3b3" />
      <path d="M80 17h36M80 22h18" stroke="#777" strokeWidth="2" />
      <path d="M100 55V40m7 15V34m7 21V28" stroke="#333" strokeWidth="4" />
    </g>
    <rect x="37" y="31" width="80" height="46" rx="4" fill="#111" stroke="#eee" />
    <circle cx="96" cy="44" r="5" fill="white" />
    {Array.from({ length: 15 }, (_, i) => <path key={i} stroke="#fff" strokeWidth=".7"
      d={`M39 ${59+i}Q57 ${28+i*3} 77 ${53+i*1.4}T115 ${53+i*1.5}`} />)}
  </svg>;
}

export function SourceDrop({ limits, onFiles, compact = false, disabled = false }) {
  return <UploadDropzone limits={limits} onFiles={onFiles} disabled={disabled}
    renderPrompt={({ dragging, extensions, limits: rules }) => <>
    {compact ? <Icon name="upload" /> : <Sheets />}
    <strong>{dragging ? 'Drop to select files' : <>Drop files here or <u>browse</u></>}</strong>
    <small>{extensions}{compact ? <br /> : ' · '}{formatBytes(rules.maxFileSizeBytes)} each
      {compact && ` · Up to ${rules.maxFilesPerUpload} files`}</small>
  </>} />;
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

export function CreatePresentation({ start, projects, limits, onProject, onCreated, onClose }) {
  const [projectId, setProjectId] = useState(start.projectId || (start.existing ? projects[0]?._id : '') || '');
  const [name, setName] = useState(start.files?.[0]?.name.replace(/\.[^.]+$/, '').slice(0, 100) || '');
  const [chosen, setChosen] = useState(start.files || []);
  const [uploaded, setUploaded] = useState([]);
  const [error, setError] = useState(start.error || '');
  const [progress, setProgress] = useState(null);
  const [planning, setPlanning] = useState(false);
  const [files, setFiles] = useState([]);
  const [refresh, setRefresh] = useState(0);
  const [checking, setChecking] = useState(false);
  const [readError, setReadError] = useState('');
  const [newProject, setNewProject] = useState(null);
  const active = progress !== null;
  const dialogBody = useRef(null);
  const ready = files.some((file) => file.processingStatus === 'processed');
  const capacity = limits?.upload?.maxFilesPerProject;
  const overCapacity = !checking && chosen.length > 0 && capacity != null && files.length + chosen.length > capacity;
  const pending = files.some(waiting);
  const processingSelection = files.some((file) => uploaded.includes(file.id) && waiting(file));
  const options = newProject && !projects.some((p) => p._id === newProject._id) ? [newProject, ...projects] : projects;

  useEffect(() => {
    if (!projectId || planning) return;
    let stopped = false;
    let timer;
    setChecking(true);
    setReadError('');
    async function read() {
      try {
        const latest = await fileService.list(projectId);
        if (stopped) return;
        setFiles(latest);
        if (latest.some(waiting)) timer = setTimeout(read, 1200);
      } catch (err) {
        if (!stopped) setReadError(err.message);
      } finally {
        if (!stopped) setChecking(false);
      }
    }
    read();
    return () => { stopped = true; clearTimeout(timer); };
  }, [projectId, refresh, planning]);

  function pick(selection, problem) {
    if (problem) return setError(problem);
    if (chosen.length + selection.length > (limits?.upload?.maxFilesPerUpload ?? 10)) {
      return setError(`Select up to ${limits?.upload?.maxFilesPerUpload ?? 10} files at once.`);
    }
    setError('');
    setChosen([...chosen, ...selection]);
    if (!name && !projectId) setName(selection[0].name.replace(/\.[^.]+$/, '').slice(0, 100));
  }

  async function next(event) {
    event.preventDefault();
    if (active || checking || overCapacity) return;
    if (!chosen.length) {
      if (ready && !processingSelection) setPlanning(true);
      return;
    }
    if (!projectId && name.trim().length < 2) return setError('Enter at least two characters for the project name.');
    setError('');
    setProgress(0);
    try {
      let destination = projectId;
      if (!destination) {
        const project = await projectService.create({ name: name.trim() });
        destination = project._id;
        setNewProject(project);
        setProjectId(destination);
        onProject();
      }
      const received = await fileService.upload(destination, chosen, setProgress);
      setChosen([]);
      setUploaded((ids) => [...ids, ...received.map(({ id }) => id)]);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(null);
    }
  }

  useEffect(() => {
    dialogBody.current?.focus({ preventScroll: true });
    dialogBody.current?.closest('dialog').scrollTo(0, 0);
  }, [planning]);

  return <Dialog title={planning ? 'Plan presentation' : 'New presentation'} busy={active} wide={planning} onClose={onClose}>
    {planning ? <div ref={dialogBody} tabIndex={-1}>
      <Suspense fallback={<p role="status">Loading brief…</p>}>
        <PlanningForm projectId={projectId} files={files} initialFileIds={uploaded} initialTheme={start.theme} inDashboard
          aiLimits={limits?.ai} onCreated={() => onCreated(projectId)} onCancel={() => setPlanning(false)} />
      </Suspense>
    </div> : <form className="db-form" onSubmit={next}>
      {start.theme && <p>Theme: <strong>{start.theme.name}</strong></p>}
      {!!options.length && <label className="db-field">Project
        <select ref={projectId ? dialogBody : null} value={projectId} disabled={active} onChange={(event) => {
          setProjectId(event.target.value);
          setFiles([]); setUploaded([]); setReadError(''); setError(''); setChecking(false);
        }}>
          <option value="">Create a new project</option>
          {options.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
        </select>
      </label>}
      {!projectId && <ProjectFields name={name} setName={setName} disabled={active} />}
      <SourceDrop limits={limits?.upload} compact disabled={active} onFiles={pick} />
      {!!chosen.length && <ul className="db-files" aria-label="Selected files">
        {chosen.map((file, index) => <li key={index}>
          <Icon name="file" /><span>{file.name}</span><small>{formatBytes(file.size)}</small>
          <IconButton label={`Remove ${file.name}`} icon="close" disabled={active}
            onClick={() => { setError(''); setChosen(chosen.filter((_, i) => index !== i)); }} />
        </li>)}
      </ul>}
      {active && <label className="db-field" role="status">Uploading {Math.round(progress * 100)}%
        <progress value={progress} max="1" /></label>}
      {error && <Alert tone="error">{error}</Alert>}
      {overCapacity && <Alert tone="error">This project can hold up to {capacity} files.
        Remove files from your selection or choose another project.</Alert>}
      {projectId && <div className="db-sources">
        {!active && !chosen.length && !readError && <div role="status">{checking ? 'Checking project files…' : pending ? 'Processing project files…'
          : ready ? 'Choose your sources in the next step.' : 'Upload a file to start planning.'}</div>}
        {readError && <Alert tone="error">{readError} <button type="button" onClick={() => setRefresh((n) => n + 1)}>Try again</button></Alert>}
        {!!files.length && <ul className="db-files" aria-label="Project files">
          {files.map((file) => <li key={file.id}>
            <Icon name="file" /><span>{file.originalName}
              {file.processingStatus === 'failed' && <small className="db-danger">{file.processingError || 'Could not process this file.'}</small>}
            </span>
            <small>{statusMeta(file.processingStatus).label}</small>
          </li>)}
        </ul>}
        {!active && <Link to={`/projects/${projectId}`}>Manage project files <Icon name="external" size={14} /></Link>}
      </div>}
      <footer>
        <Button variant="ghost" onClick={onClose} disabled={active}>Cancel</Button>
        <Button type="submit" loading={active} disabled={checking || overCapacity || (!chosen.length && (!ready || processingSelection))}
        >{active ? 'Uploading…' : chosen.length ? 'Upload files' : 'Continue to brief'}</Button>
      </footer>
    </form>}
  </Dialog>;
}
