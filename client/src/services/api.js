import axios from 'axios';

/**
 * Shared Axios instance.
 *
 * - `withCredentials` sends the HTTP-only JWT cookie.
 * - Responses are normalized into `ApiError` so UI code only deals with
 *   `{ message, code, details, status }` and never raw Axios internals.
 * - The backend envelope is `{ success, data } | { success, error }`.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Multipart twin of `api`: same base URL, cookie and error normalisation,
 * but no default Content-Type, so FormData bodies keep the browser-generated
 * multipart boundary.
 */
export const uploadApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
});

let unauthorizedHandler = null;

/** Registered by AuthContext to clear the session on any 401 response. */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, { code = 'UNKNOWN_ERROR', status = 0, details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Convert any failure into an ApiError with a message that is safe to show.
 * Raw server/stack details never reach the UI.
 */
export function toApiError(error) {
  const payload = error?.response?.data?.error;
  const status = error?.response?.status ?? 0;

  if (payload?.message) {
    return new ApiError(payload.message, { code: payload.code, status, details: payload.details ?? null });
  }
  if (error?.code === 'ERR_NETWORK' || status === 0) {
    return new ApiError('Cannot reach the server. Check that the backend is running and try again.', {
      code: 'NETWORK_ERROR',
      status,
    });
  }
  if (status === 429) {
    return new ApiError('Too many requests. Please wait a moment and try again.', {
      code: 'RATE_LIMITED',
      status,
    });
  }
  if (status >= 500) {
    return new ApiError('The server ran into a problem. Please try again.', { code: 'SERVER_ERROR', status });
  }
  return new ApiError('Something went wrong. Please try again.', { code: 'UNKNOWN_ERROR', status });
}

/** Field-level messages from validation errors, keyed by field name. */
export function fieldErrorsFrom(error) {
  if (!error?.details?.length) return {};
  return error.details.reduce((acc, detail) => {
    if (detail?.field) acc[detail.field] = detail.message;
    return acc;
  }, {});
}

function attachResponseInterceptor(instance) {
  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const response = error.response;
      if (response?.data instanceof Blob && response.data.size <= 16_384
        && response.headers?.['content-type']?.includes('application/json')) {
        try { response.data = JSON.parse(await response.data.text()); } catch { /* Use the status fallback. */ }
      }
      const normalized = toApiError(error);
      if (error?.response?.status === 401 && unauthorizedHandler) {
        unauthorizedHandler(normalized);
      }
      throw normalized;
    },
  );
}

attachResponseInterceptor(api);
attachResponseInterceptor(uploadApi);

export default api;
