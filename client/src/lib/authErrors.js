import { API_BASE_URL } from './api';

/**
 * Splits an API failure into per-field messages and one form-level message.
 * The backend sends `error.details: [{ path, message }]` for validation.
 */
export const splitAuthError = (error) => {
  const payload = error?.response?.data?.error;
  const fieldErrors = {};

  if (Array.isArray(payload?.details)) {
    payload.details.forEach(({ path, message }) => {
      if (path) fieldErrors[path] = message;
    });
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, message: null };
  }

  if (!error?.response) {
    return {
      fieldErrors,
      message: `Cannot reach ${API_BASE_URL}. Start the backend, then try again.`,
    };
  }

  return {
    fieldErrors,
    message: payload?.message ?? `Request failed with HTTP ${error.response.status}.`,
  };
};
