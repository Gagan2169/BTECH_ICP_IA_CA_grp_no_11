import { fetchAiHealth } from '../lib/aiHealthApi';
import { useAsyncData } from './useAsyncData';

/** GET /health/ai — ffmpeg + Ollama readiness for the pipeline. */
export const useAiHealth = () => useAsyncData(fetchAiHealth, 'ai-health');

export default useAiHealth;
