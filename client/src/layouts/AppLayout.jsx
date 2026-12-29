import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import Logo from '../components/ui/Logo.jsx';
import Appearance from '../components/ui/Appearance.jsx';
import StudioIcon from '../components/ui/StudioIcon.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useGoogleAvailability, useOAuthResult } from '../hooks/useGoogleAuth.js';
import AccountAvatar from '../components/auth/AccountAvatar.jsx';
import GoogleConnectionDialog from '../components/auth/GoogleConnectionDialog.jsx';
import Alert from '../components/ui/Alert.jsx';

/** Studio chrome for the project register and source workspace. */
export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { projectId } = useParams();
  const available = useGoogleAvailability();
  const [googleResult, setGoogleResult] = useOAuthResult('googleLink');
  const [menuOpen, setMenuOpen] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(null);
  const logoutPending = useRef(false);
  const account = useRef(null);
  const accountButton = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const dismiss = (event) => {
      if (!account.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [menuOpen]);

  async function handleLogout() {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setSigningOut(true);
    setLogoutError(null);
    try {
      await logout();
      navigate('/', { replace: true });
    } catch (error) {
      setLogoutError(error.status === 503
        ? 'SlideForge could not finish signing you out. You are still signed in. Please try again.'
        : 'Could not finish signing out. Please try again.');
      setMenuOpen(true);
    } finally {
      logoutPending.current = false;
      setSigningOut(false);
    }
  }

  function closeConnection() {
    setConnectionOpen(false);
    setGoogleResult(null);
    accountButton.current?.focus();
  }

  const accountControl = (
          <div className="studio-account" ref={account} onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
          }} onKeyDown={(event) => {
            if (event.key !== 'Escape' || !menuOpen) return;
            setMenuOpen(false);
            accountButton.current?.focus();
          }}>
            <button
              ref={accountButton}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? 'studio-account-menu' : undefined}
              className="studio-account-button motion-press"
            >
              <AccountAvatar name={user?.name} avatar={user?.avatar} />
              {projectId ? <span className="max-sm:sr-only max-w-[9rem] truncate text-sm font-medium text-ink-700">
                <span className="sr-only">Account: </span>{user?.name}
              </span> : <span className="db-account-label font-medium">Account</span>}
              <StudioIcon name="chevronDown" size={14} />
            </button>

            {menuOpen && (
              <div id="studio-account-menu" className="studio-account-menu motion-enter">
                <div className="border-b border-ink-100 px-3 py-2.5">
                  <p className="truncate text-sm font-semibold text-ink-900">{user?.name}</p>
                  <p className="truncate text-xs text-ink-400">{user?.email}</p>
                </div>
                {available?.googleLogin === true && (
                  <button type="button" disabled={signingOut} onClick={() => {
                    // Let the native dialog remember the persistent trigger, not the disappearing menu item.
                    accountButton.current?.focus({ preventScroll: true });
                    setMenuOpen(false);
                    setConnectionOpen(true);
                  }}>Google connection</button>
                )}
                {logoutError && <Alert tone="error" className="m-1">{logoutError}</Alert>}
                <button type="button" disabled={signingOut} onClick={handleLogout}>
                  {signingOut ? 'Signing out…' : logoutError ? 'Retry sign out' : 'Sign out'}
                </button>
              </div>
            )}
          </div>
  );
  const connection = available?.googleLogin === true && (connectionOpen || googleResult) && (
    <GoogleConnectionDialog key={user.id} callbackResult={googleResult} onClose={closeConnection} />
  );

  // The dashboard places the same session controls in its responsive navigation.
  if (!projectId) return <Outlet context={{ user, accountControl, connection }} />;

  return (
    <div className="studio-shell">
      <aside className="studio-rail" aria-label="Workspace navigation">
        <Logo to="/dashboard" className="studio-rail-mark" />
        <nav aria-label="Application">
          <NavLink to="/dashboard" end aria-label="Projects" title="Projects"><StudioIcon name="grid" /></NavLink>
          <NavLink to={`/projects/${projectId}`} end aria-label="Current project" title="Current project">
            <StudioIcon name="projects" />
          </NavLink>
        </nav>
        <Link className="studio-rail-footer" to="/" aria-label="Product overview" title="Product overview">
          <StudioIcon name="external" />
        </Link>
      </aside>
      <div className="studio-shell-body">
        <header className="studio-topbar">
          <div className="studio-crumbs">
            <Logo to="/dashboard" size="sm" className="studio-mobile-logo" />
            <Link to="/dashboard">Projects</Link>
            <StudioIcon name="chevron" size={13} />
            <strong>Source studio</strong>
          </div>
          <Appearance />
          {accountControl}
        </header>
        <main className="studio-main"><Outlet context={{ user }} /></main>
      </div>
      {connection}
    </div>
  );
}
