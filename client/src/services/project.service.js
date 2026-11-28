import api from './api.js';

/** Project endpoints. Every call resolves to domain data or throws ApiError. */

export async function list() {
  const response = await api.get('/projects');
  return response.data.data.projects;
}

export async function get(id) {
  const response = await api.get(`/projects/${id}`);
  return response.data.data.project;
}

export async function create(payload) {
  const response = await api.post('/projects', payload);
  return response.data.data.project;
}

export async function remove(id) {
  const response = await api.delete(`/projects/${id}`);
  return response.data.data;
}
