import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { approvedGoogleReturnTo, capabilities, startGoogle } from '../services/auth.service.js';
import { useAuth } from './useAuth.js';

const googleFailures = {
  cancelled: 'Google sign-in was cancelled. You can try again or use your password.',
  invalid: 'This Google sign-in attempt expired or could not be verified. Please try again.',
  unavailable: 'Google sign-in is temporarily unavailable. Try again or sign in with your password.',
  active_session: 'A SlideForge account is already signed in. Sign out before switching accounts.',
  not_registered: 'This Google account is not connected to SlideForge. Create an account, or sign in with your password to connect it.',
  use_existing_sign_in: 'A SlideForge account already uses this email. Sign in with your existing method to continue.',
  email_not_supported: 'New Google accounts need a verified Gmail or Google Workspace address. You can still register with a password.',
  registration_disabled: 'New Google registrations are paused. You can still create an account with a password.',
  session_expired: 'Your SlideForge session ended. Sign in with your password to connect Google again.',
};

export function useGoogleAvailability() {
  const [available, setAvailable] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    capabilities(controller.signal).then((result) => {
      if (!controller.signal.aborted) setAvailable(result);
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  return available;
}

export function useOAuthResult(parameter) {
  const location = useLocation();
  const navigate = useNavigate();
  const [result, setResult] = useState(() => new URLSearchParams(location.search).get(parameter));
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (!query.has(parameter)) return;
    setResult(query.get(parameter));
    query.delete(parameter);
    let state = location.state;
    if (parameter === 'google' && query.has('returnTo')) {
      state = { ...state, from: approvedGoogleReturnTo(query.get('returnTo')) };
      query.delete('returnTo');
    }
    navigate({ pathname: location.pathname, search: query.toString(), hash: location.hash }, { replace: true, state });
  }, [location, navigate, parameter]);
  return [result, setResult];
}

export function useAuthSubmission(intent, returnTo) {
  const { refreshSession } = useAuth();
  const available = useGoogleAvailability();
  const [result, setResult] = useOAuthResult('google');
  const [error, setError] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [pending, setPending] = useState(null);
  const action = useRef(null);
  const redirectRequest = useRef(null);

  useEffect(() => {
    // A browser restored from Google's back/forward history must be usable again.
    function restore(event) {
      if (event.persisted && action.current === 'google') {
        action.current = null;
        setPending(null);
        refreshSession();
      }
    }
    window.addEventListener('pageshow', restore);
    return () => {
      redirectRequest.current?.abort();
      window.removeEventListener('pageshow', restore);
    };
  }, [refreshSession]);

  function begin(method) {
    if (action.current) return false;
    action.current = method;
    setPending(method);
    setResult(null);
    setError(null);
    return true;
  }

  function finish() {
    action.current = null;
    setPending(null);
  }

  async function google() {
    if (!begin('google')) return;
    const controller = new AbortController();
    redirectRequest.current = controller;
    try {
      await startGoogle(intent, returnTo, controller.signal);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.status === 404) setUnavailable(true);
      setError(failure.status === 404 ? 'Google sign-in is currently unavailable. Continue with your password.'
        : failure.status === 403 && intent === 'register' ? googleFailures.registration_disabled
          : failure.status === 503 ? googleFailures.unavailable : failure.message);
      if (failure.status === 403 && intent === 'register') setUnavailable(true);
      finish();
    } finally {
      redirectRequest.current = null;
    }
  }

  const enabled = intent === 'login' ? available?.googleLogin : available?.googleRegistration;
  return { pending, begin, finish, google, showGoogle: enabled === true && !unavailable,
    googleMessage: error || (Object.hasOwn(googleFailures, result) ? googleFailures[result] : null),
    googleTone: !error && result === 'cancelled' ? 'info' : 'error' };
}
