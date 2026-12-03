import { API_BASE_URL } from './api';

/**
 * Turns an Axios failure into one factual sentence a user or developer can act on.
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

  const serverMessage = data?.error?.message || data?.message;
  if (serverMessage) {
    const details = data?.error?.details;
    if (Array.isArray(details) && details.length > 0) {
      const first = details[0];
      return `${serverMessage}${first?.message ? `: ${first.message}` : ''}`;
    }
    return serverMessage;
  }

  if (status === 404) {
    return `The backend answered with HTTP 404 from ${API_BASE_URL}.`;
  }

  return `The backend answered with HTTP ${status}.`;
};
