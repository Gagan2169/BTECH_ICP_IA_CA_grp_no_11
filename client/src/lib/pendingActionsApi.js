import { api } from './api';

const clean = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null));

/** GET /pending-actions?status=PENDING|COMPLETED|REJECTED|all */
export const listPendingActions = async (params = {}) => {
  const { data } = await api.get('/pending-actions', { params: clean(params) });
  return data.data;
};

/** GET /pending-actions/:id */
export const getPendingAction = async (actionId) => {
  const { data } = await api.get(`/pending-actions/${actionId}`);
  return data.data.action;
};

/** PUT /pending-actions/:id — saves an edit without posting anything. */
export const updatePendingAction = async (actionId, payload) => {
  const { data } = await api.put(`/pending-actions/${actionId}`, payload);
  return data.data.action;
};

/**
 * POST /pending-actions/:id/confirm — posts through the ledger service.
 * Safe to retry: the server claims the proposal atomically and keys the entry on
 * the proposal id, so a second call returns the existing entry.
 */
export const confirmPendingAction = async (actionId, overrides = {}) => {
  const { data } = await api.post(`/pending-actions/${actionId}/confirm`, overrides);
  return data.data;
};

/** POST /pending-actions/:id/reject — no ledger entry is created. */
export const rejectPendingAction = async (actionId) => {
  const { data } = await api.post(`/pending-actions/${actionId}/reject`, {});
  return data.data.action;
};
