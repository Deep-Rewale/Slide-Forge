import api from './api.js';

/** Auth endpoints. Every call resolves to `{ user }` or throws ApiError. */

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
