import { API_BASE_URL } from './api';

/**
 * Turns an Axios failure into one factual sentence a developer can act on.
 * Nothing is retried or swallowed here.
 */
export const describeApiError = (error) => {
  if (!error?.response) {
    if (error?.code === 'ECONNABORTED') {
      return `No response from ${API_BASE_URL} within 8 seconds. The request timed out.`;
    }
    return `Cannot reach ${API_BASE_URL}. Check that the backend is running on port 5000.`;
  }

  const { status, data } = error.response;

  // The API envelope is { success:false, error:{ code, message } }.
  const apiMessage = data?.error?.message ?? data?.message;
  const details = Array.isArray(data?.error?.details)
    ? data.error.details
        .map((detail) => (typeof detail === 'string' ? detail : detail?.message))
        .filter(Boolean)
        .join('; ')
    : null;

  if (apiMessage) {
    return details ? `HTTP ${status}: ${apiMessage} — ${details}` : `HTTP ${status}: ${apiMessage}`;
  }

  if (status === 404) {
    return `The backend answered with HTTP 404. The health route may have moved from ${API_BASE_URL}.`;
  }

  return `The backend answered with HTTP ${status}.`;
};
