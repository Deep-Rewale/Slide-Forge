import api from './api.js';

/** Presentation planning endpoints. Every call resolves to domain data or throws ApiError. */

/**
 * Start planning: validates the brief and source files, then runs the AI
 * in the background. Resolves to a presentation in the `analyzing` state;
 * poll `get` until it settles.
 */
export async function createPlan(projectId, payload) {
  const response = await api.post(`/projects/${projectId}/presentation-plan`, payload);
  return response.data.data.presentation;
}

/** One presentation with its plan, analysis and AI metadata. */
export async function get(presentationId) {
  const response = await api.get(`/presentations/${presentationId}`);
  return response.data.data.presentation;
}

/** Re-run planning (optionally overriding the stored brief). */
export async function regenerate(presentationId, payload = {}) {
  const response = await api.post(`/presentations/${presentationId}/regenerate`, payload);
  return response.data.data.presentation;
}

/** Update brief metadata (title / objective / audience). */
export async function update(presentationId, payload) {
  const response = await api.patch(`/presentations/${presentationId}`, payload);
  return response.data.data.presentation;
}

/** Delete a presentation and its plan. */
export async function remove(presentationId) {
  const response = await api.delete(`/presentations/${presentationId}`);
  return response.data.data;
}

// --- Phase 4: PowerPoint generation ---------------------------------------

/**
 * Start PPTX generation (202): the server renders in the background and
 * returns immediately with the presentation in the `generating` state.
 * Poll `get` or `status` until it settles.
 */
export async function generate(presentationId, planVersion) {
  const response = await api.post(`/presentations/${presentationId}/generate`, { planVersion });
  return response.data.data.presentation;
}

/**
 * Generation-only status: `{ state, status, warnings, error, theme,
 * rendererVersion, generatedAt, fileSize, hasFile, meta }`.
 * Cheap to poll while a render is running.
 */
export async function status(presentationId) {
  const response = await api.get(`/presentations/${presentationId}/status`);
  return response.data.data.status;
}

/**
 * Download the validated .pptx. Fetched as a blob (the auth cookie travels
 * with the request) so failures surface as errors instead of a broken
 * browser tab, then handed to the browser via a temporary object URL.
 */
export async function download(presentationId, planVersion) {
  const response = await api.get(`/presentations/${presentationId}/download`, {
    responseType: 'blob',
    params: { planVersion },
    transformResponse: [(data) => data],
  });
  const blob = response.data;
  const disposition = response.headers?.['content-disposition'] || '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const fileName = match?.[1] || `${presentationId}.pptx`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { fileName, size: blob?.size ?? 0 };
}

export async function slideAssets(presentationId, input, signal) {
  const response = await api.post(`/presentations/${presentationId}/slide-assets`, input, { signal });
  return response.data.data.asset;
}

export async function reviseSlide(presentationId, slideNumber, input) {
  const response = await api.post(`/presentations/${presentationId}/slides/${slideNumber}/regenerate`, input);
  return response.data.data;
}

/** Remove the generated file and return the presentation to `planned`. */
export async function removeGeneratedFile(presentationId) {
  const response = await api.delete(`/presentations/${presentationId}/generated-file`);
  return response.data.data.presentation;
}
