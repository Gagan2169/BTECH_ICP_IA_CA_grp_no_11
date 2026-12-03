import { api } from './api';

export const submitVoiceInput = async (audio, idempotencyKey) => {
  const { data } = await api.post('/voice-input', audio, {
    headers: {
      'Content-Type': audio.type || 'application/octet-stream',
      'Idempotency-Key': idempotencyKey,
    },
    timeout: 180000,
  });
  return data.data;
};
