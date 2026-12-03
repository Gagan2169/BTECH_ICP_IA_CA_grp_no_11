import axios from 'axios';

/** Base URL for every request. Comes from client/.env (VITE_API_BASE_URL). */
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

export const HEALTH_PATH = '/health';
export const DATABASE_HEALTH_PATH = '/health/database';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
});

/** Attach or clear the bearer token used by every authenticated request. */
export const setAuthToken = (token) => {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
};

// One place to notice an expired or revoked token, so no screen has to.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      window.dispatchEvent(new Event('munim:unauthorized'));
    }
    return Promise.reject(error);
  },
);

export default api;
