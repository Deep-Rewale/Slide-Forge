import { Component, lazy, Suspense, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import * as files from '../../services/file.service.js';
import * as projects from '../../services/project.service.js';
import { download } from '../../services/presentation.service.js';
import formatDate from '../../utils/formatDate.js';
import { seedExportPreview } from '../export/exportPreview.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import { ActionMenu, Icon, IconButton } from './Controls.jsx';
import { GlassFolder, InteractiveCard } from './lightswind/Cards.jsx';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './lightswind/HoverCard.jsx';
import { Skeleton } from './lightswind/Skeleton.jsx';
import './library.css';

const SlideCover = lazy(() => import('./SlideCover.jsx'));
const statusNames = {
  active: 'Active', archived: 'Archived', draft: 'Draft', planned: 'Planned',
  analyzing: 'Analyzing', generating: 'Rendering', generated: 'Generated', failed: 'Failed',
};
const orderNames = { updated: 'Last updated', created: 'Date created', name: 'Name A–Z', reverse: 'Name Z–A' };
const itemName = (item) => item.title || item.name;
const hasCover = (deck) => deck.plan?.slides?.length > 0;
const countLabel = (count, label) => `${count} ${label}${count === 1 ? '' : 's'}`;
const cardTransition = { layout: { duration: 0.25, ease: [0.22, 1, 0.36, 1] } };

function sortBy(order) {
  if (order === 'name' || order === 'reverse') {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    return (a, b) => collator.compare(itemName(a), itemName(b)) * (order === 'reverse' ? -1 : 1);
  }
  const key = order === 'created' ? 'createdAt' : 'updatedAt';
  return (a, b) => new Date(b[key]) - new Date(a[key]);
}

function Choice({ label, icon, value, choices, change }) {
  return <label className="db-choice" data-filtered={icon === 'filter' && !!value}>
    <Icon name={icon} size={16} />
    <select aria-label={label} value={value} onChange={(event) => change(event.target.value)}>
      {Object.entries(choices).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
    <Icon name="chevronDown" size={14} />
  </label>;
}

export function LibrarySkeleton({ kind, layout, count }) {
  return <div className="db-loading" role="status">
    <span className="sr-only">Loading {kind}</span>
    <ul className="db-entries" data-layout={layout} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <li key={index} className="db-entry">
        <div className="db-card-link">
          <Skeleton className="db-card-art" />
          <div className="db-card-copy">
            <Skeleton className="db-card-skeleton-title" />
            <Skeleton className="db-card-skeleton-meta" />
          </div>
        </div>
      </li>)}
    </ul>
  </div>;
}

// A broken asset or older slide must never prevent opening its project.
class CoverBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Cover({ deck, compact = false }) {
  const fallback = <div className="db-placeholder"><Icon name="slides" size={28} />
    {!compact && <span>{deck.plan ? 'Preview unavailable' : statusNames[deck.status]}</span>}</div>;
  return <div className="db-cover" aria-hidden="true" inert>
    {hasCover(deck) ? <CoverBoundary key={`${deck.id}:${deck.planVersion}`} fallback={fallback}>
      <Suspense fallback={<Skeleton className="db-placeholder" />}>
        <SlideCover deck={deck} fallback={fallback} />
      </Suspense>
    </CoverBoundary> : fallback}
  </div>;
}

function ProjectPreview({ project, presentations, children, reduced, activePreview, setActivePreview }) {
  const id = useId();
  const [extra, setExtra] = useState(null);
  const pending = useRef(false);
  const records = presentations ?? extra?.presentations;
  const cover = records?.find(hasCover);

  async function readDetails() {
    if (pending.current) return;
    pending.current = true;
    const [sources, detail] = await Promise.allSettled([
      files.list(project._id),
      records ? null : projects.get(project._id),
    ]);
    setExtra({
      fileCount: sources.status === 'fulfilled' ? sources.value?.length : undefined,
      presentations: detail.status === 'fulfilled' ? detail.value?.presentations ?? records : records,
    });
    pending.current = false;
  }

  function changePreview(open) {
    setActivePreview((active) => open ? project._id : active === project._id ? null : active);
    if (open) readDetails();
  }

  return <HoverCard open={activePreview === project._id} onOpenChange={changePreview} reduced={reduced}>
    <HoverCardTrigger>{(open) => children(cover, open ? id : undefined)}</HoverCardTrigger>
    <HoverCardContent id={id}>
      {cover && <Cover deck={cover} compact />}
      <strong className="db-tooltip-title">{project.name}</strong>
      {project.description && <p className="db-tooltip-description">{project.description}</p>}
      <dl>
        {records && <><dt>Presentations</dt><dd>{records.length}</dd></>}
        {Number.isInteger(extra?.fileCount) && <><dt>Source files</dt><dd>{extra.fileCount}</dd></>}
        {formatDate(project.updatedAt) && <><dt>Last updated</dt><dd>{formatDate(project.updatedAt)}</dd></>}
        {statusNames[project.status] && <><dt>Status</dt><dd>{statusNames[project.status]}</dd></>}
      </dl>
    </HoverCardContent>
  </HoverCard>;
}

export function LibraryEntry({ item, presentations, layout, reduced, open, remember, activePreview, setActivePreview, onDetails }) {
  const { user } = useAuth();
  const metadata = useId();
  const [transfer, setTransfer] = useState(null);
  const project = item.project || item;
  const path = `/projects/${project._id}`;
  const editor = `/presentations/${item.id}`;
  const name = itemName(item);
  const deck = !!item.id;
  const count = item.plan?.slides?.length ?? item.slideCount;
  const updated = formatDate(item.updatedAt);
  const status = item.generation?.stale && item.status === 'generated' ? 'Export outdated' : statusNames[item.status];
  const secondary = deck ? project.name : item.description;
  const busy = ['generating', 'analyzing'].includes(item.status);
  async function save() {
    if (transfer?.busy) return;
    setTransfer({ busy: true });
    try {
      await download(item.id, item.planVersion, item.generation.artifact?.jobId);
      setTransfer(null);
    } catch (err) {
      setTransfer({ error: err.message });
    }
  }
  const actions = [
    item.plan && { label: 'Open editor', icon: 'edit', to: editor },
    (item.plan || item.status === 'analyzing' || item.status === 'failed') &&
      { label: item.plan ? 'Review outline' : 'View planning status', icon: 'slides', to: `${editor}?view=outline` },
    item.plan && item.status !== 'analyzing' && {
      label: item.status === 'generating' ? 'View generation status' : item.generation?.hasFile ? 'View PowerPoint' : 'Review & generate PowerPoint',
      icon: 'export', to: `${editor}?view=export`,
      run: () => seedExportPreview(user, { ...item, project: project._id }),
    },
    !item.plan && item.status === 'failed' && { label: 'Version history', icon: 'clock', to: editor },
    onDetails ? { label: 'Presentation details', icon: 'slides', run: onDetails } :
      { label: 'Open project', icon: 'projects', to: path },
    !item.id && { label: 'New presentation', icon: 'plus', run: () => open({ type: 'create', projectId: project._id }) },
    item.generation?.hasFile && !transfer?.busy && { label: 'Download PowerPoint', icon: 'export', run: save },
    !busy && { label: `Delete ${item.id ? 'presentation' : 'project'}`, icon: 'trash', danger: true,
      run: () => open({ type: 'delete', target: item }) },
  ].filter(Boolean);
  function link(cover, previewId) {
    const opensDetails = onDetails && !item.plan;
    const CardLink = opensDetails ? 'button' : Link;
    const destination = opensDetails
      ? { type: 'button', onClick: event => onDetails(event.currentTarget) }
      : { to: item.plan ? editor : deck && busy ? `${editor}?view=outline` : path, onClick: remember };
    return <CardLink className="db-card-link" {...destination} aria-label={onDetails ? undefined : `Open ${name}`}
      aria-describedby={previewId ? `${metadata} ${previewId}` : metadata} title={deck ? name : undefined}>
      <div className="db-card-art" aria-hidden="true">
        {/* Project the shared artwork inside its new slot. Row hit areas and
            menus stay in their own cells throughout the layout change. */}
        <motion.div className="db-card-preview" layout={reduced ? false : 'size'} layoutDependency={layout} transition={cardTransition}>
          {deck ? <InteractiveCard reduced={reduced}><Cover deck={item} /></InteractiveCard> :
            <GlassFolder icon={<Icon name="projects" size={20} />} reduced={reduced}>
              {cover && <Cover deck={cover} compact />}
            </GlassFolder>}
        </motion.div>
      </div>
      <div className="db-card-copy">
        {onDetails && <span className="sr-only">Open </span>}
        <strong className="db-card-name">{name}</strong>
        <div className="db-card-meta" id={metadata} aria-hidden={onDetails ? true : undefined}>
          {secondary && <span className="db-card-secondary">{secondary}</span>}
          <div className="db-card-facts">
            {status && <span className={`db-card-status${item.status === 'failed' ? ' db-danger' : ''}`}>{status}</span>}
            {updated && <time dateTime={item.updatedAt} title={deck ? 'Last edited' : 'Last updated'}>{updated}</time>}
            {deck && count > 0 && <span>{countLabel(count, 'slide')}</span>}
          </div>
        </div>
      </div>
    </CardLink>;
  }

  return <li className="db-entry">
    {deck ? link() : <ProjectPreview project={project} presentations={presentations} reduced={reduced}
      activePreview={activePreview} setActivePreview={setActivePreview}>{link}</ProjectPreview>}
    <div className="db-card-actions">
      <ActionMenu name={name} actions={actions} />
    </div>
    {transfer?.busy && <small role="status">Downloading…</small>}
    {transfer?.error && <Alert tone="error">{transfer.error}</Alert>}
  </li>;
}

function EmptyLibrary({ kind, search, status, partial, onClear }) {
  const decks = kind === 'presentations';
  const filtered = search || status;
  const statusName = statusNames[status]?.toLowerCase();
  const title = search ? `No matching ${kind}` : status ? (statusName ? `No ${statusName} ${kind}` : `No ${kind} with that status`) :
    decks && partial ? 'No presentations in the loaded projects' : `No ${kind} yet`;
  const message = search ? (status ? 'Try a different search or clear your filters.' : 'Try a different name or reset your search.') :
    status ? `Clear the status filter to see other ${kind}.` : decks ?
      (partial ? 'Load more projects to look for more presentations.' : 'Start a presentation with uploaded or existing project files.') :
      'Create a project to keep your source files and presentations together.';

  return <div className="db-empty">
    <div role="status">
      <span className="db-empty-icon" aria-hidden="true"><Icon name={filtered ? 'search' : decks ? 'slides' : 'projects'} size={22} /></span>
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
    {filtered && <Button size="sm" variant="secondary" onClick={onClear}>{status ? 'Clear filters' : 'Reset search'}</Button>}
  </div>;
}

export default function Library({ kind, library, overview, search, options, update, open, onView, remember, onClear }) {
  const reduced = useReducedMotion();
  const [activePreview, setActivePreview] = useState(null);
  const decks = kind === 'presentations';
  const heading = decks ? 'Presentations' : 'Projects';
  const { order = 'updated', status = '', layout = 'grid' } = options;
  const count = overview ? (decks ? 6 : 3) : (options.count ?? 12);
  const source = decks ? library.decks : library.all;
  const matches = source.filter((item) => (!status || item.status === status) &&
    [itemName(item), item.description, item.project?.name].some((text) => text?.toLowerCase().includes(search)));
  const entries = matches.sort(sortBy(order)).slice(0, count);
  const statuses = Object.entries(statusNames).filter(([key]) => decks !== ['active', 'archived'].includes(key));
  const pending = (library.query.isLoading && !library.query.data) || (decks && library.loading);
  const filtered = !!(search || status);
  const Heading = overview ? 'h2' : 'h1';
  const change = (patch) => {
    setActivePreview(null);
    update({ ...options, ...patch });
  };
  return <section className={`db-library db-${kind}`} aria-labelledby={`db-${kind}`}>
    <header className="db-section-head">
      <Heading id={`db-${kind}`}>{overview && decks && !filtered && order === 'updated' ? 'Recent presentations' : heading}</Heading>
      <div className="db-tools">
        {(!!source.length || !!status) && <>
          <Choice label={`${heading} status`} value={status} icon="filter" choices={{ '': 'All statuses', ...Object.fromEntries(statuses) }}
            change={(value) => change({ status: value })} />
          <Choice label={`Sort ${kind}`} value={order} icon="sort" choices={orderNames} change={(value) => change({ order: value })} />
          <div role="group" aria-label={`${heading} view`} className="db-switch">
            {['grid', 'list'].map((view) => <IconButton key={view} icon={view} label={`${heading} ${view} view`}
              aria-pressed={layout === view} onClick={() => change({ layout: view })} />)}
          </div>
        </>}
        {!decks && <Button variant="secondary" size="sm" aria-label="New project" onClick={() => open({ type: 'project' })}>
          <Icon name="plus" size={16} /><span>New project</span></Button>}
      </div>
    </header>
    {decks && !!library.missing.length && <Alert tone="error">Couldn’t load presentations from {library.missing.length} {library.missing.length === 1 ? 'project' : 'projects'}.{' '}
      <button onClick={() => library.refresh()}>Retry</button></Alert>}
    {!!entries.length && <ul className="db-entries" data-layout={layout}>
      {entries.map((item) => <LibraryEntry item={item} presentations={library.records[item._id]?.presentations}
        layout={layout} reduced={reduced} open={open} key={item.id || item._id} remember={remember}
        activePreview={activePreview} setActivePreview={setActivePreview} />)}
    </ul>}
    {pending && <LibrarySkeleton kind={kind} layout={layout} count={entries.length ? 1 : 3} />}
    {!pending && !entries.length && <EmptyLibrary kind={kind} search={search} status={status}
      partial={!!(library.remaining || library.missing.length)} onClear={onClear} />}
    {matches.length > count && <button className="db-more" onClick={() => overview ? onView(kind, true) : change({ count: count + 12 })}>
      {overview ? `View all ${kind}` : `Show more ${kind}`} <Icon name="arrow" size={16} /></button>}
    {decks && !!library.remaining && <button disabled={pending} className="db-more" onClick={library.loadMore}>
      Load presentations from {Math.min(library.pageSize, library.remaining)} more projects <Icon name="plus" size={16} /></button>}
  </section>;
}
