import { api } from './api';

const clean = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null));

/** GET /contacts — every row carries the customer's latest entry. */
export const listContacts = async (params = {}) => {
  const { data } = await api.get('/contacts', { params: clean(params) });
  return data.data;
};

/** GET /contacts/:id */
export const getContact = async (contactId) => {
  const { data } = await api.get(`/contacts/${contactId}`);
  return data.data.contact;
};

/** POST /contacts */
export const createContact = async (payload) => {
  const { data } = await api.post('/contacts', payload);
  return data.data.contact;
};

/** PUT /contacts/:id — name, phone and notes only; money never changes here. */
export const updateContact = async (contactId, payload) => {
  const { data } = await api.put(`/contacts/${contactId}`, payload);
  return data.data.contact;
};

/**
 * DELETE /contacts/:id archives the customer. The backend deactivates rather
 * than deletes, so ledger history stays readable.
 */
export const archiveContact = async (contactId) => {
  const { data } = await api.delete(`/contacts/${contactId}`);
  return data.data;
};
