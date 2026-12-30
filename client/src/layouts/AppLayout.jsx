import { useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import StudioIcon from '../components/ui/StudioIcon.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useGoogleAvailability, useOAuthResult } from '../hooks/useGoogleAuth.js';
import AccountAvatar from '../components/auth/AccountAvatar.jsx';
import GoogleConnectionDialog from '../components/auth/GoogleConnectionDialog.jsx';
import Alert from '../components/ui/Alert.jsx';

/** Shared session controls for the dashboard and Source Studio. */
export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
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
            event.preventDefault();
            setMenuOpen(false);
            accountButton.current?.focus();
          }}>
            <button
              ref={accountButton}
              type="button"
              onClick={event => {
                event.currentTarget.focus({ preventScroll: true });
                setMenuOpen(open => !open);
              }}
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? 'studio-account-menu' : undefined}
              className="studio-account-button motion-press"
            >
              <AccountAvatar name={user?.name} avatar={user?.avatar} />
              <span className="db-account-label font-medium">Account</span>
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

  return <Outlet context={{ user, accountControl, connection }} />;
}
