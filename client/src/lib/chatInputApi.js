import { api } from './api';

export const submitChatInput = async (payload) => {
  const { data } = await api.post('/chat-input', payload, { timeout: 180000 });
  return data.data;
};
