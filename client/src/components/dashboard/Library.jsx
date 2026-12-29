import { Component, lazy, Suspense, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { download } from '../../services/presentation.service.js';
import formatDate from '../../utils/formatDate.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import { ActionMenu, Icon, IconButton } from './Controls.jsx';

const SlideCover = lazy(() => import('./SlideCover.jsx'));
const statusNames = {
  active: 'Active', archived: 'Archived', draft: 'Draft', planned: 'Planned',
  analyzing: 'Analyzing', generating: 'Rendering', generated: 'Generated', failed: 'Failed',
};
const orderNames = { updated: 'Last updated', created: 'Date created', name: 'Name A–Z', reverse: 'Name Z–A' };
const itemName = (item) => item.title || item.name;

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
    <Icon name={icon} size={16} /><span>{choices[value]}</span><Icon name="chevronDown" size={14} />
    <select aria-label={label} value={value} onChange={(event) => change(event.target.value)}>
      {Object.entries(choices).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  </label>;
}

// A broken asset or older slide must never prevent opening its project.
class CoverBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Cover({ deck }) {
  const fallback = <div className="db-placeholder"><Icon name="slides" size={28} />
    <span>{deck.plan ? 'Preview unavailable' : statusNames[deck.status]}</span></div>;
  return <div className="db-cover" aria-hidden="true" inert>
    {deck.plan?.slides?.length ? <CoverBoundary key={deck.planVersion} fallback={fallback}>
      <Suspense fallback={<div className="db-placeholder" />}>
        <SlideCover deck={deck} fallback={fallback} />
      </Suspense>
    </CoverBoundary> : fallback}
  </div>;
}

function Entry({ item, open, remember }) {
  const metadata = useId();
  const [transfer, setTransfer] = useState(null);
  const project = item.project || item;
  const path = `/projects/${project._id}`;
  const editor = `/presentations/${item.id}`;
  const name = itemName(item);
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
    !item.plan && item.status === 'failed' && { label: 'Version history', icon: 'clock', to: editor },
    { label: 'Open project', icon: 'projects', to: path },
    !item.id && { label: 'New presentation', icon: 'plus', run: () => open({ type: 'create', projectId: project._id }) },
    item.generation?.hasFile && !transfer?.busy && { label: 'Download PowerPoint', icon: 'export', run: save },
    !busy && { label: `Delete ${item.id ? 'presentation' : 'project'}`, icon: 'trash', danger: true,
      run: () => open({ type: 'delete', target: item }) },
  ].filter(Boolean);
  return <li className="db-entry">
    <div className="db-item">
      {item.id ? <Cover deck={item} /> : <Icon name="projects" size={23} />}
      <div className="db-details">
        <strong><Link to={item.plan ? editor : path} aria-label={`Open ${name}`} title={name}
          aria-describedby={metadata} onClick={remember}>{name}</Link></strong>
        <div className="db-meta" id={metadata}>
          {item.id && <span>{project.name}</span>}
          <span className={item.status === 'failed' ? 'db-danger' : undefined}>
            {item.generation?.stale && item.status === 'generated' ? 'Export outdated' : statusNames[item.status]}
          </span>
          <time dateTime={item.updatedAt}>{formatDate(item.updatedAt)}</time>
        </div>
        {item.description && <p>{item.description}</p>}
        {transfer?.busy && <small role="status">Downloading…</small>}
      </div>
    </div>
    <ActionMenu name={name} actions={actions} />
    {transfer?.error && <Alert tone="error">{transfer.error}</Alert>}
  </li>;
}

export default function Library({ kind, library, overview, search, options, update, open, onView, remember, onClear }) {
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
  const change = (patch) => update({ ...options, ...patch });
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
      {entries.map((item) => <Entry item={item} open={open} key={item.id || item._id} remember={remember} />)}
    </ul>}
    {pending && <div className="db-loading" role="status" aria-label={`Loading ${kind}`}><i /><i /><i /></div>}
    {!pending && !entries.length && <div className="db-empty" role="status">
      <Icon name={decks ? 'slides' : 'projects'} size={24} />
      <div><strong>{filtered ? `No matching ${kind}` : decks && (library.remaining || library.missing.length)
        ? 'No presentations in the loaded projects' : `No ${kind} yet`}</strong>
        <p>{filtered ? 'Try a different name or status.' : decks ? 'Upload files or choose sources from a project.' : 'Organize your files and presentations in a project.'}</p>
      </div>
      {filtered && <Button size="sm" variant="secondary" onClick={onClear}>Clear filters</Button>}
    </div>}
    {matches.length > count && <button className="db-more" onClick={() => overview ? onView(kind, true) : change({ count: count + 12 })}>
      {overview ? `View all ${kind}` : `Show more ${kind}`} <Icon name="arrow" size={16} /></button>}
    {decks && !!library.remaining && <button disabled={pending} className="db-more" onClick={library.loadMore}>
      Load presentations from {Math.min(library.pageSize, library.remaining)} more projects <Icon name="plus" size={16} /></button>}
  </section>;
}
