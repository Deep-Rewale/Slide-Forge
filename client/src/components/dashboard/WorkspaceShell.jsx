import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import Logo from '../ui/Logo.jsx';
import { useAppearance } from '../ui/Appearance.jsx';
import { Dialog, Icon, IconButton } from './Controls.jsx';
import DashboardSearch from './DashboardSearch.jsx';
import './dashboard.css';

const sections = [
  ['home', 'Home', 'home'],
  ['presentations', 'Presentations', 'slides'],
  ['projects', 'Projects', 'projects'],
];

function Navigation({ view, projects, theme, setTheme, onView, onGallery, onRecent, projectId }) {
  return <>
    <nav aria-label="Workspace">
      {sections.map(([id, name, icon]) => <button key={id} aria-label={name} data-tip={name}
        aria-current={view === id ? 'page' : undefined} onClick={() => onView(id)}>
        <Icon name={icon} /><span>{name}</span>
      </button>)}
      <button aria-label="Theme gallery" data-tip="Theme gallery" aria-current={view === 'themes' ? 'page' : undefined}
        onClick={(event) => onGallery(event.currentTarget)}>
        <Icon name="theme" /><span>Theme gallery</span>
      </button>
    </nav>
    {!!projects.length && <nav aria-label="Recent projects" className="db-recents">
      <p>Recent projects</p>
      {projects.slice(0, 5).map((project) => <Link key={project._id} to={`/projects/${project._id}`} title={project.name}
        aria-current={projectId === project._id ? 'page' : undefined} onClick={onRecent}>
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

const railKey = 'slideforge.dashboard.navigation';

export default function WorkspaceShell({ view, projects, projectId, onView, onGallery, search, action, contentRef, children, overlays, modalOpen }) {
  const { accountControl, connection } = useOutletContext();
  const [theme, setTheme] = useAppearance();
  const [rail, setRail] = useState(() => {
    try { return localStorage.getItem(railKey) || 'expanded'; } catch { return 'expanded'; }
  });
  const [hoverRail, setHoverRail] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const drawerFocus = useRef(null);
  const sidebar = useRef(null);
  const searchInput = useRef(null);
  const compact = rail === 'collapsed';
  const railOpen = !compact || hoverRail;

  useEffect(() => {
    const shortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        searchInput.current.focus();
        searchInput.current.select();
      }
    };
    const desktop = matchMedia('(min-width: 761px)');
    const hideDrawer = () => {
      setHoverRail(false);
      if (desktop.matches) {
        if (drawerFocus.current) drawerFocus.current = contentRef.current;
        setDrawer(false);
      }
    };
    desktop.addEventListener('change', hideDrawer);
    document.addEventListener('keydown', shortcut);
    return () => {
      desktop.removeEventListener('change', hideDrawer);
      document.removeEventListener('keydown', shortcut);
    };
  }, [contentRef]);

  useLayoutEffect(() => {
    if (drawer || modalOpen || !drawerFocus.current) return;
    drawerFocus.current.focus({ preventScroll: true });
    drawerFocus.current = null;
  }, [drawer, modalOpen]);

  useEffect(() => {
    if (!hoverRail) return;
    const dismiss = event => {
      if (event.key !== 'Escape' || event.defaultPrevented ||
        document.querySelector('dialog[open], .db-sidebar .studio-account-button[aria-expanded="true"]')) return;
      const panel = sidebar.current;
      if (panel.querySelector(':is(.db-logo, .db-recents a):focus')) {
        event.preventDefault();
        panel.querySelector('header button').focus({ preventScroll: true });
      }
      setHoverRail(false);
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [hoverRail]);

  const navigation = <Navigation {...{ view, projects, theme, setTheme, projectId }}
    onRecent={event => {
      if (!drawer || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      drawerFocus.current = contentRef.current;
      setDrawer(false);
    }}
    onView={(next) => {
      if (drawer) drawerFocus.current = contentRef.current;
      setDrawer(false);
      onView(next);
    }}
    onGallery={(origin) => {
      if (view === 'themes') return;
      if (drawer) drawerFocus.current = null;
      setDrawer(false);
      onGallery(origin);
    }} />;

  return <div data-dashboard={theme} data-rail={rail} data-source-studio={projectId ? '' : undefined}>
    {/* Aceternity Sidebar: https://ui.aceternity.com/components/sidebar */}
    <aside ref={sidebar} className="db-sidebar" aria-label="Workspace navigation" data-sidebar-open={railOpen}
      onPointerEnter={event => {
        if (compact && event.pointerType === 'mouse') setHoverRail(true);
      }}
      onPointerLeave={event => {
        if (!event.currentTarget.querySelector(':is(.db-logo, .db-recents a):focus-visible')) setHoverRail(false);
      }}
      onBlur={event => {
        if (!event.currentTarget.matches(':hover') && !event.currentTarget.contains(event.relatedTarget)) setHoverRail(false);
      }}>
      <header>
        <IconButton icon="panel" label={compact ? (railOpen ? 'Pin sidebar open' : 'Expand sidebar') : 'Collapse sidebar'}
          aria-expanded={railOpen} onClick={() => {
            const next = compact ? 'expanded' : 'collapsed';
            setHoverRail(false);
            setRail(next);
            try { localStorage.setItem(railKey, next); } catch { /* Keep the in-memory preference. */ }
          }} />
        <Logo className="db-logo" />
      </header>
      {navigation}
      {accountControl}
    </aside>
    <div className="db-workspace">
      <header className="db-top">
        <IconButton label="Open navigation" icon="menu" aria-haspopup="dialog" aria-expanded={drawer}
          onClick={event => {
            drawerFocus.current = event.currentTarget;
            setDrawer(true);
          }} />
        <DashboardSearch {...search} inputRef={searchInput} />
        {action}
      </header>
      <main className="db-content" ref={contentRef} tabIndex={-1}>{children}</main>
    </div>
    {drawer && <Dialog drawer title="SlideForge" onClose={() => setDrawer(false)}>{navigation}</Dialog>}
    {overlays}
    {connection}
  </div>;
}
