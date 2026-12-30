import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useMatch, useNavigate, useNavigationType } from 'react-router-dom';
import api from '../services/api.js';
import useAsync from '../hooks/useAsync.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import { Dialog, Icon } from '../components/dashboard/Controls.jsx';
import { CreatePresentation, ProjectDialog, SourceDrop } from '../components/dashboard/Creation.jsx';
import WorkspaceShell from '../components/dashboard/WorkspaceShell.jsx';
import Library from '../components/dashboard/Library.jsx';
import useLibrary from '../components/dashboard/useLibrary.js';
import '../components/dashboard/themes.css';

const ThemeGallery = lazy(() => import('../components/dashboard/ThemePicker.jsx'));
const ThemeViewer = lazy(() => import('../components/dashboard/ThemePicker.jsx').then(module => ({ default: module.ThemeViewer })));
const ExploreThemes = lazy(() => import('../components/dashboard/ExploreThemes.jsx'));
const getLimits = async () => (await api.get('/health')).data.data;

function ThemeLoading({ shelf = false }) {
  return <section role="status" className="db-theme-loading">
    {shelf ? <h2>Explore themes</h2> : <h1>Theme gallery</h1>}
    <span className="sr-only">Loading themes</span>
    <div aria-hidden="true">{[0, 1, 2].map((index) => <span key={index} />)}</div>
  </section>;
}

export default function DashboardPage() {
  const inGallery = !!useMatch('/dashboard/themes');
  useDocumentTitle(inGallery ? 'Theme gallery' : 'Dashboard');
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const [dialog, open] = useState(null);
  const [themePreview, setThemePreview] = useState(null);
  const content = useRef(null);
  const galleryOrigin = useRef(null);
  const limits = useAsync(getLimits);
  // History state keeps private search text out of URLs and restores filters on Back.
  const [state, setState] = useState(() => location.state?.library ?? {});
  const { view = 'home', limit = 12, term = '' } = state;
  const library = useLibrary(limit);
  const searching = term.trim().toLowerCase();
  const home = view === 'home';
  const showDecks = view === 'presentations' || (home && (library.loading || library.decks.length || library.remaining ||
    library.missing.length || state.presentations?.status || searching));
  const canSelect = (theme) => !theme.version || !!limits.data?.ai?.designRecommendations;
  const galleryState = { ...location.state, library: state, fromDashboard: !inGallery };

  function update(patch, replace = true) {
    const next = { ...state, ...patch };
    setState(next);
    navigate({ pathname: location.pathname, search: location.search },
      { replace, state: { ...location.state, library: next } });
  }
  function onView(next, keepSearch = false) {
    if (inGallery) {
      const library = { ...state, view: next, term: keepSearch ? term : '' };
      setState(library);
      navigate('/dashboard', { state: { library } });
    } else update({ view: next, term: keepSearch ? term : '' }, next === view);
    window.scrollTo({ top: 0, behavior: 'instant' });
    content.current?.focus({ preventScroll: true });
  }
  function openGallery(origin) {
    if (inGallery) return;
    galleryOrigin.current = origin;
    setThemePreview(null);
    navigate('/dashboard/themes', { state: galleryState });
  }
  function returnFromGallery() {
    if (location.state?.fromDashboard) navigate(-1);
    else navigate('/dashboard', { state: { library: state } });
  }
  function previewTheme(theme, role, trigger) {
    trigger.focus({ preventScroll: true });
    setThemePreview({ theme, role, trigger });
  }
  function selectTheme(theme, trigger) {
    trigger.focus({ preventScroll: true });
    open({ type: 'create', theme });
  }
  useLayoutEffect(() => {
    setThemePreview(null);
    if (inGallery || !galleryOrigin.current) return;
    const target = galleryOrigin.current;
    galleryOrigin.current = null;
    (target.isConnected ? target : content.current)?.focus({ preventScroll: true });
  }, [inGallery]);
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
  function section(kind) {
    return <Library key={kind} kind={kind} overview={home} search={searching} open={open} onView={onView}
      library={{ ...library, loadMore: () => update({ limit: limit + library.pageSize }) }}
      options={state[kind] || {}} update={(options) => update({ [kind]: options })} remember={remember}
      onClear={() => update({ term: '', [kind]: { ...state[kind], status: '' } })} />;
  }

  const search = {
    label: home ? 'Search projects and presentations' : `Search ${view}`, value: term,
    onChange: (term) => {
      const next = { ...state, term };
      setState(next);
      if (inGallery) navigate('/dashboard', { state: { library: next } });
    },
    onBlur: () => { if (term !== (location.state?.library?.term || '')) update({ term }); },
    onClear: () => update({ term: '' }),
  };
  const overlays = <>
    {themePreview && <Suspense fallback={<Dialog title={themePreview.theme.name} onClose={() => setThemePreview(null)}>
      <div role="status"><span className="sr-only">Loading preview</span><div className="db-skeleton db-skeleton-preview" aria-hidden="true" /></div>
    </Dialog>}>
      <ThemeViewer preview={themePreview} canSelect={canSelect} onSelect={selectTheme}
        galleryState={inGallery ? undefined : galleryState} onClose={() => setThemePreview(null)} />
    </Suspense>}
    {dialog?.type === 'create' && <CreatePresentation projects={library.all} start={dialog} limits={limits.data}
      onProject={library.query.execute} onClose={close} onCreated={(id) => {
       close(); library.refresh(id); library.query.execute();
        setThemePreview(null);
        const next = { view: 'presentations', term: '', presentations: {}, limit: Math.max(limit, library.all.findIndex((p) => p._id === id) + 1) };
        if (inGallery) {
          const libraryState = { ...state, ...next };
          setState(libraryState);
          navigate('/dashboard', { state: { library: libraryState } });
        } else update(next);
      }} />}
    {['project', 'delete'].includes(dialog?.type) && <ProjectDialog target={dialog.target} onClose={close} onSaved={() => {
      close();
      if (dialog.target?.id) library.refresh(dialog.target.project._id);
      else library.query.execute();
      if (!dialog.target) update({ term: '', projects: {}, view: 'projects' });
      content.current?.focus();
    }} />}
  </>;
  return <WorkspaceShell view={inGallery ? 'themes' : view} projects={library.all} onView={onView}
    onGallery={openGallery} search={search} contentRef={content} modalOpen={!!dialog} overlays={overlays}
    action={<Button aria-label="New presentation" onClick={() => open({ type: 'create' })}>
      <Icon name="plus" /><span>New<span> presentation</span></span>
    </Button>}>
        {inGallery ? <Suspense fallback={<ThemeLoading />}>
          <ThemeGallery canSelect={canSelect} onPreview={previewTheme} onSelect={selectTheme} goBack={returnFromGallery} />
        </Suspense> : <>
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
              <button onClick={(event) => openGallery(event.currentTarget)}>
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
          </div>}
        {home && !searching && <Suspense fallback={<ThemeLoading shelf />}>
          <ExploreThemes galleryState={galleryState} canSelect={canSelect} onPreview={previewTheme} onSelect={selectTheme} />
        </Suspense>}
        </>}
  </WorkspaceShell>;
}
