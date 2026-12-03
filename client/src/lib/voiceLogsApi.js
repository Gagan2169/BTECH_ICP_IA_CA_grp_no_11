import { api } from './api';

const clean = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null));

/** GET /voice-logs — audit list with per-filter counts. */
export const listVoiceLogs = async (params = {}) => {
  const { data } = await api.get('/voice-logs', { params: clean(params) });
  return data.data;
};

/** GET /voice-logs/:id */
export const getVoiceLog = async (logId) => {
  const { data } = await api.get(`/voice-logs/${logId}`);
  return data.data.log;
};

/**
 * Fetches the retained audio as a blob and hands back an object URL. The token
 * is sent as usual, so the file is never publicly reachable. The caller must
 * revoke the URL when it is done with it.
 */
export const fetchVoiceAudioUrl = async (logId) => {
  const { data } = await api.get(`/voice-logs/${logId}/audio`, { responseType: 'blob' });
  return URL.createObjectURL(data);
};

/**
 * POST /voice-logs/:id/reprocess — runs the retained audio through the AI
 * pipeline again. Used when the server was missing a local tool the first time.
 */
export const reprocessVoiceLog = async (logId) => {
  const { data } = await api.post(`/voice-logs/${logId}/reprocess`);
  return data.data.log;
};
