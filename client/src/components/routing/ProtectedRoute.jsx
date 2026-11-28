import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import FullScreenLoader from '../ui/FullScreenLoader.jsx';

/**
 * Gate for authenticated areas.
 * While the session probe is running we show a loader instead of flashing
 * the login page; guests are redirected with the intended destination saved
 * in navigation state.
 */
export default function ProtectedRoute({ children }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullScreenLoader label="Checking your session…" />;

  if (status === 'guest') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return children;
}
