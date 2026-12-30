import api from './api.js';

const designRoute = (id) => `/presentations/${id}/design-recommendation`;
export async function getDesignRecommendation(id, signal, preview = true) {
  return (await api.get(designRoute(id), { params: preview ? { preview: 1 } : {}, signal })).data.data;
}
export async function getDesignLayouts(id, params, signal) {
  return (await api.get(`/presentations/${id}/design-layouts`, { params, signal })).data.data;
}
export async function requestDesignRecommendation(id, input) {
  return (await api.post(designRoute(id), input)).data.data;
}
export async function acceptDesignRecommendation(id, proposalId, planVersion) {
  return (await api.post(`${designRoute(id)}/${proposalId}/accept`, { planVersion })).data.data;
}
export async function rejectDesignRecommendation(id, proposalId, planVersion) {
  return (await api.post(`${designRoute(id)}/${proposalId}/reject`, { planVersion })).data.data;
}

export async function getPictureCatalog(id, signal) {
  return (await api.get(`/presentations/${id}/pictures`, { signal })).data.data;
}

export async function getSourcePicture(id, ref, size, signal) {
  const { fileId, id: assetId, revision } = ref;
  return (await api.get(`/presentations/${id}/pictures/${fileId}/${assetId}/${revision}/${size}`,
    { signal, responseType: 'blob' })).data;
}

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
export async function get(presentationId, options) {
  const response = await api.get(`/presentations/${presentationId}`, options);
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
export async function generate(presentationId, planVersion, options) {
  const response = await api.post(`/presentations/${presentationId}/generate`, { planVersion }, options);
  return response.data.data.presentation;
}

/**
 * Generation-only status: `{ state, status, warnings, error, theme,
 * rendererVersion, generatedAt, fileSize, hasFile, meta }`.
 * Cheap to poll while a render is running.
 */
export async function status(presentationId, options) {
  const response = await api.get(`/presentations/${presentationId}/status`, options);
  return response.data.data.status;
}

/**
 * Download the validated .pptx. Fetched as a blob (the auth cookie travels
 * with the request) so failures surface as errors instead of a broken
 * browser tab, then handed to the browser via a temporary object URL.
 */
export async function download(presentationId, planVersion, jobId, onDownloadProgress) {
  const response = await api.get(`/presentations/${presentationId}/download`, {
    responseType: 'blob',
    params: { planVersion, jobId },
    onDownloadProgress,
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

export async function getQuality(presentationId, signal, { statusOnly = false } = {}) {
  const suffix = statusOnly ? '/status' : '';
  const response = await api.get(`/presentations/${presentationId}/quality${suffix}`, { signal, timeout: 15_000 });
  return response.data.data.quality;
}

export async function analyzeQuality(presentationId, signal) {
  const response = await api.post(`/presentations/${presentationId}/quality/analyze`, {}, { signal, timeout: 15_000 });
  return response.data.data.quality;
}

export async function getCritique(presentationId, signal, { statusOnly = false } = {}) {
  const suffix = statusOnly ? '/status' : '';
  const response = await api.get(`/presentations/${presentationId}/quality/critique${suffix}`, { signal, timeout: 15_000 });
  return response.data.data.critique;
}

export async function requestCritique(presentationId, planVersion, signal) {
  const response = await api.post(`/presentations/${presentationId}/quality/critique`, { planVersion }, { signal, timeout: 15_000 });
  return response.data.data.critique;
}

const refinementsPath = (presentationId) => `/presentations/${presentationId}/quality/refinements`;

export async function getRefinement(presentationId, signal, proposalId, statusOnly = false) {
  const suffix = proposalId ? `/${proposalId}${statusOnly ? '/status' : ''}` : '';
  const response = await api.get(`${refinementsPath(presentationId)}${suffix}`, { signal, timeout: 15_000 });
  return response.data.data.refinement;
}

export async function requestRefinement(presentationId, input, signal) {
  const response = await api.post(refinementsPath(presentationId), input, { signal, timeout: 15_000 });
  return response.data.data.refinement;
}

export async function applyRefinement(presentationId, proposalId, planVersion) {
  const response = await api.post(`${refinementsPath(presentationId)}/${proposalId}/apply`,
    { planVersion, confirmed: true }, { timeout: 15_000 });
  return response.data.data;
}

export async function rejectRefinement(presentationId, proposalId, planVersion, signal) {
  const response = await api.post(`${refinementsPath(presentationId)}/${proposalId}/reject`, { planVersion }, { signal, timeout: 15_000 });
  return response.data.data.refinement;
}

export async function previewQualityFixes(presentationId, input, signal) {
  const response = await api.post(`/presentations/${presentationId}/quality/fixes/preview`, input, { signal, timeout: 15_000 });
  return response.data.data.preview;
}

export async function applyQualityFixes(presentationId, input) {
  const response = await api.post(`/presentations/${presentationId}/quality/fixes/apply`, input, { timeout: 15_000 });
  return response.data.data;
}

/** Remove the generated file and return the presentation to `planned`. */
export async function removeGeneratedFile(presentationId) {
  const response = await api.delete(`/presentations/${presentationId}/generated-file`);
  return response.data.data.presentation;
}

const versionsPath = (id) => `/presentations/${id}/versions`;

export async function listVersions(id, before) {
  const response = await api.get(versionsPath(id), { params: { before } });
  return response.data.data;
}

export async function saveVersion(id, planVersion, name) {
  const response = await api.post(versionsPath(id), { planVersion, name });
  return response.data.data;
}

export async function getVersion(id, versionId) {
  const response = await api.get(`${versionsPath(id)}/${versionId}`);
  return response.data.data;
}

export async function getVersionAsset(id, versionId, slideNumber, signal) {
  const response = await api.get(`${versionsPath(id)}/${versionId}/slides/${slideNumber}/asset`, { signal });
  return response.data.data.asset;
}

export async function restoreVersion(id, versionId, planVersion) {
  const response = await api.post(`${versionsPath(id)}/${versionId}/restore`, { planVersion, confirmed: true });
  return response.data.data;
}

export async function getExportReview(id) {
  const response = await api.get(`/presentations/${id}/export-review`);
  return response.data.data.exportReview;
}
