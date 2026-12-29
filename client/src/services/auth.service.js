import api from './api.js';

/** Core SlideForge session endpoints. */

export async function register(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data.data;
}

export async function login(payload) {
  const response = await api.post('/auth/login', payload);
  return response.data.data;
}

export async function logout() {
  const response = await api.post('/auth/logout');
  return response.data.data;
}

export async function me() {
  const response = await api.get('/auth/me');
  return response.data.data;
}

export async function capabilities(signal) {
  const response = await api.get('/auth/capabilities', { signal });
  return response.data.data;
}

export function approvedGoogleReturnTo(value) {
  const path = typeof value === 'string' ? value.split(/[?#]/, 1)[0] : '';
  return /^\/(?:dashboard|(?:projects|presentations)\/[0-9a-fA-F]{24})$/.test(path) ? path : '/dashboard';
}

function followGoogleAuthorization({ data }) {
  let url;
  try {
    url = new URL(data?.data?.authorizationUrl);
  } catch {
    // Treat malformed addresses the same as unexpected Google endpoints.
  }
  if (!url || url.origin !== 'https://accounts.google.com' || url.pathname !== '/o/oauth2/v2/auth' || url.username || url.password) {
    throw new Error('Could not open Google sign-in. Please try again.');
  }
  window.location.assign(url.href);
}

export async function startGoogle(intent, returnTo, signal) {
  const response = await api.post('/auth/google/start', { intent, returnTo: approvedGoogleReturnTo(returnTo) }, { signal });
  if (!signal.aborted) followGoogleAuthorization(response);
}

export async function startGoogleLink(signal) {
  const response = await api.post('/auth/google/link/start', {}, { signal });
  if (!signal.aborted) followGoogleAuthorization(response);
}

export async function googleLinkStatus(signal) {
  const response = await api.get('/auth/google/link/status', { signal });
  return { ...response.data.data, tag: response.headers.etag };
}

export async function confirmGoogleLink(password, tag) {
  const response = await api.post('/auth/google/link/confirm', { confirmed: true, password }, {
    headers: { 'If-Match': tag },
  });
  return response.data.data;
}
