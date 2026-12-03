import axios from 'axios';

/** Base URL for every request. Comes from client/.env (VITE_API_BASE_URL). */
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

export const HEALTH_PATH = '/health';
export const DATABASE_HEALTH_PATH = '/health/database';
export const TOKEN_STORAGE_KEY = 'munim_token';
export const OWNER_STORAGE_KEY = 'munim_owner';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
});

<<<<<<< HEAD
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
=======
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url ?? '';
    const isAuthRoute = url.includes('/auth/login') || url.includes('/auth/signup');

    if (status === 401 && !isAuthRoute) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(OWNER_STORAGE_KEY);
      window.dispatchEvent(new Event('munim:unauthorized'));
    }

>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    return Promise.reject(error);
  },
);

<<<<<<< HEAD
=======
export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((res) => res.data.data),
  signup: (payload) => api.post('/auth/signup', payload).then((res) => res.data.data),
  me: () => api.get('/auth/me').then((res) => res.data.data),
};

export const dashboardApi = {
  getSummary: () => api.get('/dashboard').then((res) => res.data.data),
};

export const contactsApi = {
  list: (params = {}) => api.get('/contacts', { params }).then((res) => res.data.data),
  create: (payload) => api.post('/contacts', payload).then((res) => res.data.data),
  get: (id) => api.get(`/contacts/${id}`).then((res) => res.data.data),
  update: (id, payload) => api.put(`/contacts/${id}`, payload).then((res) => res.data.data),
  remove: (id) => api.delete(`/contacts/${id}`).then((res) => res.data.data),
};

export const ledgerApi = {
  listEntries: (contactId, params = {}) =>
    api.get(`/contacts/${contactId}/entries`, { params }).then((res) => res.data.data),
  addEntry: (contactId, payload) =>
    api.post(`/contacts/${contactId}/entries`, payload).then((res) => res.data.data),
  undoEntry: (entryId) => api.post(`/entries/${entryId}/undo`).then((res) => res.data.data),
};

export const integrationsApi = {
  getVoiceNotes: () => api.get('/voice-notes').then((res) => res.data.data),
  getWaStatus: () => api.get('/wa/status').then((res) => res.data.data),
  getMonthlyReport: () => api.get('/reports/monthly').then((res) => res.data.data),
};

>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
export default api;
