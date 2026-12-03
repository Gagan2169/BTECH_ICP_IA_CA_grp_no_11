import { api } from './api';

/**
 * GET /health/ai — whether the local pipeline can actually run here
 * (ffmpeg present, Ollama reachable with the configured model).
 * Public, like the other health routes.
 */
export const fetchAiHealth = async () => {
  const { data } = await api.get('/health/ai');
  return data.data;
};
