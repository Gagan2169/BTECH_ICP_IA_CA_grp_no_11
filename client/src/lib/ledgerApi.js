import { api } from './api';

const clean = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null));

/** GET /dashboard — balances, today's activity, pending count, WhatsApp state. */
export const getDashboard = async () => {
  const { data } = await api.get('/dashboard');
  return data.data;
};

/** GET /contacts/:id/entries — history plus lifetime totals. */
export const getContactEntries = async (contactId, params = {}) => {
  const { data } = await api.get(`/contacts/${contactId}/entries`, { params: clean(params) });
  return data.data;
};

/** POST /contacts/:id/entries — the only way this screen adds money. */
export const createEntry = async (contactId, payload) => {
  const { data } = await api.post(`/contacts/${contactId}/entries`, payload);
  return data.data;
};

/**
 * POST /entries/:id/undo — posts a reversal; the original entry stays.
 * The note is what the history will show for the reversal.
 */
export const undoEntry = async (entryId, note) => {
  const { data } = await api.post(`/entries/${entryId}/undo`, note ? { note } : {});
  return data.data;
};

/** GET /entries — all-contact search with filters and paging. */
export const searchEntries = async (params = {}) => {
  const { data } = await api.get('/entries', { params: clean(params) });
  return data.data;
};
