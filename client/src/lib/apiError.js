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

  if (status === 404) {
    return `The backend answered with HTTP 404. The health route may have moved from ${API_BASE_URL}.`;
  }

  if (data?.message) {
    return `HTTP ${status}: ${data.message}`;
  }

  return `The backend answered with HTTP ${status}.`;
};
