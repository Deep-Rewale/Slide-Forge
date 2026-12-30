import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import FullScreenLoader from '../ui/FullScreenLoader.jsx';

/**
 * Gate for authenticated areas.
 * While the session probe is running we show a loader instead of flashing
 * the login page; guests are redirected with the intended destination saved
 * in navigation state.
 */
export default function ProtectedRoute({ children, pending }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return pending ?? <FullScreenLoader workspace label="Checking your session…" />;

  if (status === 'guest') {
    const query = new URLSearchParams(location.search);
    const googleLink = query.has('googleLink');
    if (googleLink) query.delete('googleLink');
    const remaining = query.toString();
    const search = googleLink ? (remaining ? `?${remaining}` : '') : location.search;
    return <Navigate to={googleLink ? '/login?google=session_expired' : '/login'} replace
      state={{ from: `${location.pathname}${search}` }} />;
  }

  return children;
}
