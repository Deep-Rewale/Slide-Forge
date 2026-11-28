import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authService from '../services/auth.service.js';
import { setUnauthorizedHandler } from '../services/api.js';

/**
 * Session state for the whole app.
 *
 * status: 'loading' | 'authenticated' | 'guest'
 * The initial probe runs once on mount; any 401 from the API (including an
 * expired cookie mid-session) resets the context back to 'guest'.
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  const refreshSession = useCallback(async () => {
    try {
      const { user: currentUser } = await authService.me();
      setUser(currentUser);
      setStatus('authenticated');
      return currentUser;
    } catch {
      // 401 here simply means "no active session" — a normal outcome.
      setUser(null);
      setStatus('guest');
      return null;
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setStatus('guest');
    });
    refreshSession();
    return () => setUnauthorizedHandler(null);
  }, [refreshSession]);

  const login = useCallback(async (credentials) => {
    const { user: currentUser } = await authService.login(credentials);
    setUser(currentUser);
    setStatus('authenticated');
    return currentUser;
  }, []);

  const register = useCallback(async (payload) => {
    const { user: currentUser } = await authService.register(payload);
    setUser(currentUser);
    setStatus('authenticated');
    return currentUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Local session state is cleared either way; if the call failed the
      // cookie simply remains valid server-side until it expires.
    } finally {
      setUser(null);
      setStatus('guest');
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === 'authenticated',
      refreshSession,
      login,
      register,
      logout,
    }),
    [user, status, refreshSession, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
