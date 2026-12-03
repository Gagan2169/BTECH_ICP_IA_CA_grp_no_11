import { API_BASE_URL } from './api';

/** Turns an Axios failure into one factual sentence a user can act on. */
export const describeApiError = (error) => {
  if (!error?.response) {
    if (error?.code === 'ECONNABORTED') {
      return `No response from ${API_BASE_URL} within the request timeout.`;
    }
    return `Cannot reach ${API_BASE_URL}. Check that the backend is running.`;
  }

  const { status, data } = error.response;
  const message = data?.error?.message ?? data?.message;
  const details = Array.isArray(data?.error?.details)
    ? data.error.details
        .map((detail) => (typeof detail === 'string' ? detail : detail?.message))
        .filter(Boolean)
        .join('; ')
    : null;

  if (message) return details ? `HTTP ${status}: ${message} — ${details}` : `HTTP ${status}: ${message}`;
  if (status === 404) return `The backend answered with HTTP 404 from ${API_BASE_URL}.`;
  return `The backend answered with HTTP ${status}.`;
};
