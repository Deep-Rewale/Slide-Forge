import api, { uploadApi } from './api.js';

/** File endpoints. Every call resolves to domain data or throws ApiError. */

/** Files of a project, newest first. */
export async function list(projectId, options) {
  const response = await api.get(`/projects/${projectId}/files`, options);
  return response.data.data.files;
}

/** One file record. */
export async function get(fileId) {
  const response = await api.get(`/files/${fileId}`);
  return response.data.data.file;
}

/** Cheap polling payload: status, error and parser for one file. */
export async function status(fileId, options) {
  const response = await api.get(`/files/${fileId}/status`, options);
  return response.data.data.status;
}

/** The normalized document (preview-capped) plus the file record. */
export async function content(fileId) {
  const response = await api.get(`/files/${fileId}/content`);
  return response.data.data;
}

/** Reset and run the extraction pipeline again. */
export async function reprocess(fileId) {
  const response = await api.post(`/files/${fileId}/reprocess`);
  return response.data.data.file;
}

/** Delete a file: record, extracted content and stored bytes. */
export async function remove(fileId) {
  const response = await api.delete(`/files/${fileId}`);
  return response.data.data;
}

/**
 * Upload several files in one multipart request.
 *
 * @param {string} projectId target project
 * @param {File[]} files     browser File objects from an input or drop
 * @param {(fraction: number | null) => void} [onProgress] 0..1, or null if the total is unknown
 * @param {AbortSignal} [signal] Stops the browser transfer; it cannot undo a saved file.
 */
export async function upload(projectId, files, onProgress, signal) {
  const form = new FormData();
  for (const file of files) form.append('files', file);

  const response = await uploadApi.post(`/projects/${projectId}/files/upload`, form, {
    signal,
    onUploadProgress: (event) => {
      onProgress?.(event.total ? Math.min(1, event.loaded / event.total) : null);
    },
  });
  return response.data.data.files;
}
