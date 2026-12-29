import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useOutletContext } from 'react-router-dom';
import api from '../services/api.js';
import useAsync from '../hooks/useAsync.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import Logo from '../components/ui/Logo.jsx';
import { useAppearance } from '../components/ui/Appearance.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import { Dialog, Icon, IconButton } from '../components/dashboard/Controls.jsx';
import { CreatePresentation, ProjectDialog, SourceDrop } from '../components/dashboard/Creation.jsx';
import Library from '../components/dashboard/Library.jsx';
import useLibrary from '../components/dashboard/useLibrary.js';
import '../components/dashboard/dashboard.css';

const sections = [
  ['home', 'Home', 'home'],
  ['presentations', 'Presentations', 'slides'],
  ['projects', 'Projects', 'projects'],
];
const gallery = { type: 'gallery' };
const ThemePicker = lazy(() => import('../components/dashboard/ThemePicker.jsx'));
const getLimits = async () => (await api.get('/health')).data.data;
const previews = [
  ['cinematic', 'cover', 'Cinematic'], ['swiss-grid', 'text', 'Swiss Grid'],
  ['studio-pop', 'conclusion', 'Studio Pop'], ['data-intelligence', 'evidence', 'Data Intelligence'],
];

function usePreference(key, initial) {
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem(key) || initial; } catch { return initial; }
  });
  return [value, (next) => {
    setValue(next);
    try { localStorage.setItem(key, next); } catch { /* In-memory preference still works. */ }
  }];
}

function Navigation({ view, projects, theme, setTheme, onView, open }) {
  return <>
    <nav aria-label="Workspace">
      {sections.map(([id, name, icon]) => <button key={id} aria-label={name} data-tip={name}
        aria-current={view === id ? 'page' : undefined} onClick={() => onView(id)}>
        <Icon name={icon} /><span>{name}</span>
      </button>)}
      <button aria-label="Theme gallery" data-tip="Theme gallery" onClick={() => open(gallery)}>
        <Icon name="theme" /><span>Theme gallery</span>
      </button>
    </nav>
    {!!projects.length && <nav aria-label="Recent projects" className="db-recents">
      <p>Recent projects</p>
      {projects.slice(0, 5).map((project) => <Link key={project._id} to={`/projects/${project._id}`} title={project.name}>
        <Icon name="projects" size={16} /><span>{project.name}</span>
      </Link>)}
    </nav>}
    <div className="db-nav-end">
      <Link aria-label="Product overview" data-tip="Product overview" to="/"><Icon name="external" /><span>Product overview</span></Link>
      <div className="db-appearance">
        <span>Appearance</span>
        <div className="db-switch" role="group" aria-label="Dashboard appearance">
          {['light', 'dark', 'system'].map((mode) => <IconButton key={mode} icon={mode}
            label={`${mode[0].toUpperCase() + mode.slice(1)} mode`} aria-pressed={theme === mode} onClick={() => setTheme(mode)} />)}
        </div>
      </div>
    </div>
  </>;
}

function ThemeStrip({ open }) {
  return <section className="db-preview" aria-labelledby="db-explore">
    <header className="db-section-head">
      <h2 id="db-explore">Explore themes</h2>
      <button className="db-more" onClick={() => open(gallery)}>View all themes <Icon name="arrow" size={16} /></button>
    </header>
    <ul>
      {previews.map(([id, role, name]) => <li key={id}>
        <button onClick={() => open({ type: 'preview', id, role })}>
          <img src={`${import.meta.env.BASE_URL}theme-previews/${id}/${role}.webp`} alt="" width="560" height="315" loading="lazy" />
          {name}<Icon name="external" size={15} />
        </button>
      </li>)}
    </ul>
  </section>;
}

export default function DashboardPage() {
  useDocumentTitle('Dashboard');
  const { accountControl, connection } = useOutletContext();
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const [theme, setTheme] = useAppearance();
  const [rail, setRail] = usePreference('slideforge.dashboard.navigation', 'expanded');
  const [dialog, open] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const search = useRef(null);
  const content = useRef(null);
  const limits = useAsync(getLimits);
  // History state keeps private search text out of URLs and restores filters on Back.
  const [state, setState] = useState(() => location.state?.library ?? {});
  const { view = 'home', limit = 12, term = '' } = state;
  const library = useLibrary(limit);
  const searching = term.trim().toLowerCase();
  const home = view === 'home';
  const compact = rail === 'collapsed';
  const showDecks = view === 'presentations' || (home && (library.decks.length || library.remaining ||
    library.missing.length || state.presentations?.status || searching));
  const canSelect = (theme) => !theme.version || !!limits.data?.ai?.designRecommendations;

  function update(patch, replace = true) {
    const next = { ...state, ...patch };
    setState(next);
    navigate({ pathname: location.pathname, search: location.search },
      { replace, state: { ...location.state, library: next } });
  }
  function onView(next, keepSearch = false) {
    setDrawer(false);
    update({ view: next, term: keepSearch ? term : '' }, next === view);
    window.scrollTo({ top: 0, behavior: 'instant' });
    content.current?.focus({ preventScroll: true });
  }
  function close() { open(null); }
  function remember(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    // A click can blur search and replace the entry before React renders the new key.
    const entry = window.history.state?.key ?? location.key;
    try { sessionStorage.setItem('slideforge.dashboard.return', JSON.stringify([entry, event.currentTarget.pathname])); }
    catch { /* Storage may be disabled. */ }
  }
  useEffect(() => {
    if (navigationType === 'POP') setState(location.state?.library ?? {});
  }, [navigationType, location]);
  useEffect(() => {
    if (!library.query.data || library.loading) return;
    try {
      const key = 'slideforge.dashboard.return';
      const [entry, path] = JSON.parse(sessionStorage.getItem(key) || '[]');
      if (!entry) return;
      sessionStorage.removeItem(key);
      if (entry !== location.key) return;
      const link = Array.from(content.current.querySelectorAll('.db-entry a')).find((item) => item.pathname === path);
      link?.focus();
    } catch { /* No return target. */ }
  }, [location.key, library.query.data, library.loading]);
  useEffect(() => {
    const shortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        search.current.focus();
        search.current.select();
      }
    };
    const desktop = matchMedia('(min-width: 761px)');
    const hideDrawer = () => { if (desktop.matches) setDrawer(false); };
    desktop.addEventListener('change', hideDrawer);
    document.addEventListener('keydown', shortcut);
    return () => {
      desktop.removeEventListener('change', hideDrawer);
      document.removeEventListener('keydown', shortcut);
    };
  }, []);
  const navigation = <Navigation projects={library.all} view={view} onView={onView} theme={theme} setTheme={setTheme}
    open={(next) => { setDrawer(false); open(next); }} />;
  function section(kind) {
    return <Library key={kind} kind={kind} overview={home} search={searching} open={open} onView={onView}
      library={{ ...library, loadMore: () => update({ limit: limit + library.pageSize }) }}
      options={state[kind] || {}} update={(options) => update({ [kind]: options })} remember={remember}
      onClear={() => update({ term: '', [kind]: { ...state[kind], status: '' } })} />;
  }

  return <div data-dashboard={theme} data-rail={rail}>
    <aside className="db-sidebar" aria-label="Workspace navigation">
      <header>
        <Logo className="db-logo" />
        <IconButton icon="panel" label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compact} onClick={() => setRail(compact ? 'expanded' : 'collapsed')} />
      </header>
      {navigation}
      {accountControl}
    </aside>
    <div className="db-workspace">
      <header className="db-top">
        <IconButton label="Open navigation" icon="menu" onClick={() => setDrawer(true)} />
        <label className="db-search">
          <Icon name="search" />
          <input type="search" ref={search} value={term} onChange={(event) => setState({ ...state, term: event.target.value })}
            onBlur={() => { if (term !== (location.state?.library?.term || '')) update({ term }); }}
            aria-label={home ? 'Search projects and presentations' : `Search ${view}`} aria-keyshortcuts="Control+k Meta+k"
            placeholder="Search" />
          {!term && <kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>}
        </label>
        <Button aria-label="New presentation" onClick={() => open({ type: 'create' })}>
          <Icon name="plus" /><span>New<span> presentation</span></span>
        </Button>
      </header>
      <main className="db-content" ref={content} tabIndex={-1}>
        {home && !searching && <section aria-labelledby="db-create">
          <h1 id="db-create">Create a presentation</h1>
          <div className="db-start">
            <SourceDrop limits={limits.data?.upload} onFiles={(files, error) => open({ type: 'create', files, error })} />
            <div className="db-shortcuts">
              <button onClick={() => open(library.all.length ? { type: 'create', existing: true } : { type: 'project' })}>
                <Icon name={library.all.length ? 'projects' : 'folderPlus'} size={22} />
                <span>{library.all.length ? 'Use project files' : 'Create a project'}
                  <small>{library.all.length ? 'Choose previously uploaded sources' : 'Keep files and presentations together'}</small></span>
                <Icon name="arrow" />
              </button>
              <button onClick={() => open(gallery)}>
                <Icon name="layout" size={22} />
                <span>Browse themes<small>Compare presentation styles</small></span>
                <Icon name="arrow" />
              </button>
            </div>
          </div>
        </section>}
        {home && searching && <h1>Search results</h1>}
        {library.query.isError ? <Alert tone="error">{library.query.error.message}{' '}
          <button onClick={() => library.query.execute()}>Try again</button></Alert> :
          <div className="db-sections" key={view}>
            {!!showDecks && section('presentations')}
            {(home || view === 'projects') && section('projects')}
            {home && !searching && !showDecks && !library.loading && !library.query.isLoading && <ThemeStrip open={open} />}
          </div>}
      </main>
    </div>
    {drawer && <Dialog drawer title="SlideForge" onClose={() => setDrawer(false)}>{navigation}</Dialog>}
    {['gallery', 'preview'].includes(dialog?.type) && <Suspense fallback={<Dialog title="Loading themes…" onClose={close} />}>
      <ThemePicker {...dialog} canSelect={canSelect} showAll={() => open(gallery)} onClose={close}
        onSelect={(theme) => open({ type: 'create', theme })} />
    </Suspense>}
    {dialog?.type === 'create' && <CreatePresentation projects={library.all} start={dialog} limits={limits.data}
      onProject={library.query.execute} onClose={close} onCreated={(id) => {
        close(); library.refresh(id); library.query.execute();
        update({ view: 'presentations', term: '', presentations: {}, limit: Math.max(limit, library.all.findIndex((p) => p._id === id) + 1) });
      }} />}
    {['project', 'delete'].includes(dialog?.type) && <ProjectDialog target={dialog.target} onClose={close} onSaved={() => {
      close();
      if (dialog.target?.id) library.refresh(dialog.target.project._id);
      else library.query.execute();
      if (!dialog.target) update({ term: '', projects: {}, view: 'projects' });
      content.current?.focus();
    }} />}
    {connection}
  </div>;
}
