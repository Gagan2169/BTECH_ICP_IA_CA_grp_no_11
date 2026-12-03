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

export default api;
