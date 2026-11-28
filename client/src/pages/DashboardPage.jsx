import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import useAsync from '../hooks/useAsync.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import * as projectService from '../services/project.service.js';
import { fieldErrorsFrom } from '../services/api.js';
import Card from '../components/ui/Card.jsx';
import Button, { ButtonLink } from '../components/ui/Button.jsx';
import Input, { Textarea } from '../components/ui/Input.jsx';
import Alert from '../components/ui/Alert.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import formatDate from '../utils/formatDate.js';

function ProjectSkeleton() {
  return (
    <div className="rounded-xl border border-ink-100 bg-white p-5">
      <div className="animate-pulse space-y-3">
        <div className="h-4 w-2/3 rounded bg-ink-100" />
        <div className="h-3 w-full rounded bg-ink-100" />
        <div className="h-3 w-4/5 rounded bg-ink-100" />
        <div className="h-px w-full bg-ink-100" />
      </div>
    </div>
  );
}

function ProjectCard({ project, pendingDelete, deleting, onDelete }) {
  const confirming = pendingDelete === project._id;

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-base font-semibold text-ink-950">
            <Link
              to={`/projects/${project._id}`}
              className="transition-colors hover:text-ember-700"
              aria-label={`Open ${project.name}`}
            >
              {project.name}
            </Link>
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-500">
            {project.description || 'No description yet.'}
          </p>
        </div>
        <Badge tone={project.status === 'active' ? 'success' : 'neutral'}>{project.status}</Badge>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-ink-100 pt-4">
        <span className="text-xs text-ink-400">Updated {formatDate(project.updatedAt)}</span>
        <div className="flex items-center gap-2">
          <ButtonLink to={`/projects/${project._id}`} size="sm" variant="secondary">
            Open
          </ButtonLink>
          {confirming ? (
            <button
              type="button"
              onClick={() => onDelete(null)}
              className="text-xs font-medium text-ink-400 hover:text-ink-700"
            >
              Cancel
            </button>
          ) : null}
          <Button
            size="sm"
            variant={confirming ? 'primary' : 'danger'}
            loading={deleting && confirming}
            onClick={() => onDelete(project)}
          >
            {confirming ? 'Confirm delete' : 'Delete'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard');

  const fetchProjects = useCallback(() => projectService.list(), []);
  const projectsQuery = useAsync(fetchProjects);
  const projects = projectsQuery.data || [];

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [values, setValues] = useState({ name: '', description: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [creating, setCreating] = useState(false);

  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);

  function handleValueChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleCreate(event) {
    event.preventDefault();
    setFormError(null);

    const errors = {};
    if (values.name.trim().length < 2) errors.name = 'Project name must be at least 2 characters.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setCreating(true);
    try {
      await projectService.create({ name: values.name.trim(), description: values.description.trim() });
      setValues({ name: '', description: '' });
      setShowCreateForm(false);
      await projectsQuery.execute();
    } catch (error) {
      const details = fieldErrorsFrom(error);
      if (Object.keys(details).length) setFieldErrors(details);
      setFormError(error.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(project) {
    if (!project) {
      setPendingDeleteId(null);
      return;
    }
    if (pendingDeleteId !== project._id) {
      setPendingDeleteId(project._id);
      setActionError(null);
      return;
    }

    setDeleting(true);
    setActionError(null);
    try {
      await projectService.remove(project._id);
      setPendingDeleteId(null);
      await projectsQuery.execute();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ember-700">Workspace</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink-950">Projects</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
            Group the files you upload and the presentations you generate from them.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {projectsQuery.isSuccess ? (
            <span className="text-sm text-ink-400">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'}
            </span>
          ) : null}
          <Button onClick={() => setShowCreateForm((open) => !open)} aria-expanded={showCreateForm}>
            {showCreateForm ? 'Close' : 'New project'}
          </Button>
        </div>
      </div>

      {/* Create form */}
      <AnimatePresence initial={false}>
        {showCreateForm ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <Card className="p-5 sm:p-6">
              <h2 className="text-base font-semibold text-ink-950">New project</h2>
              <form onSubmit={handleCreate} noValidate className="mt-4 space-y-4">
                {formError ? <Alert tone="error">{formError}</Alert> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Project name"
                    name="name"
                    placeholder="Q4 sales deck"
                    value={values.name}
                    onChange={handleValueChange}
                    error={fieldErrors.name}
                    disabled={creating}
                  />
                  <Textarea
                    label="Description"
                    name="description"
                    placeholder="Optional context for this project"
                    value={values.description}
                    onChange={handleValueChange}
                    error={fieldErrors.description}
                    disabled={creating}
                    rows={1}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Button type="submit" loading={creating}>
                    {creating ? 'Creating…' : 'Create project'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setShowCreateForm(false);
                      setFormError(null);
                      setFieldErrors({});
                    }}
                    disabled={creating}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Project list states */}
      {actionError ? (
        <Alert tone="error" title="Action failed">
          {actionError}
        </Alert>
      ) : null}

      {projectsQuery.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <ProjectSkeleton />
          <ProjectSkeleton />
          <ProjectSkeleton />
        </div>
      ) : projectsQuery.isError ? (
        <Card className="flex flex-col items-center gap-4 p-8 text-center">
          <Alert tone="error" className="max-w-lg">
            {projectsQuery.error.message}
          </Alert>
          <Button variant="secondary" onClick={() => projectsQuery.execute()}>
            Try again
          </Button>
        </Card>
      ) : projects.length === 0 && !showCreateForm ? (
        <EmptyState
          icon={
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-10 w-10">
              <path d="M4 7a2 2 0 0 1 2-2h4l2 2.5h6a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z" />
            </svg>
          }
          title="No projects yet"
          description="Create your first project to start uploading files and building presentations."
          action={<Button onClick={() => setShowCreateForm(true)}>Create project</Button>}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project._id}
              project={project}
              pendingDelete={pendingDeleteId}
              deleting={deleting}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Upcoming workspace areas — real empty states, no dead buttons. */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-950">Recent presentations</h2>
            {projectsQuery.isLoading ? <Spinner size="sm" /> : null}
          </div>
          <EmptyState
            title="No presentations yet"
            description="Presentations you generate from uploaded files will appear here, ready to preview and download."
          />
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-950">Uploaded files</h2>
          </div>
          <EmptyState
            title="No files uploaded yet"
            description="Open a project to upload PDFs, documents, spreadsheets and images, then review each file's extraction status and source references."
            action={
              projects.length > 0 ? (
                <ButtonLink to={`/projects/${projects[0]._id}`} variant="secondary" size="sm">
                  Open a project
                </ButtonLink>
              ) : null
            }
          />
        </section>
      </div>
    </div>
  );
}
