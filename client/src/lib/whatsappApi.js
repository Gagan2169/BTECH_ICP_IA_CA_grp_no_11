import { api } from './api';

/** All of these are owner-only; the bearer token comes from the shared instance. */

export const fetchWhatsAppStatus = async () => {
  const { data } = await api.get('/whatsapp/status');
  return data.data.whatsapp;
};

export const fetchWhatsAppQr = async () => {
  const { data } = await api.get('/whatsapp/qr');
  return data.data;
};

/** Last message received and last successful processing, from stored logs. */
export const fetchWhatsAppActivity = async () => {
  const { data } = await api.get('/whatsapp/activity');
  return data.data;
};

export const connectWhatsApp = async () => {
  const { data } = await api.post('/whatsapp/connect');
  return data.data.whatsapp;
};

export const requestPairingCode = async (phoneNumber) => {
  const { data } = await api.post('/whatsapp/pair', { phoneNumber });
  return data.data.pairing;
};

export const cancelPairing = async () => {
  const { data } = await api.post('/whatsapp/pair/cancel');
  return data.data.whatsapp;
};

export const logoutWhatsApp = async () => {
  const { data } = await api.post('/whatsapp/logout');
  return data.data.whatsapp;
};

/** POST /whatsapp/test-message — one message through the existing client. */
export const sendTestMessage = async ({ to, text }) => {
  const payload = {};
  if (to) payload.to = to;
  if (text) payload.text = text;
  const { data } = await api.post('/whatsapp/test-message', payload);
  return data.data;
};
