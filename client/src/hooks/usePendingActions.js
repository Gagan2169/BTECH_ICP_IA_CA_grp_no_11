import { listPendingActions } from '../lib/pendingActionsApi';
import { useAsyncData } from './useAsyncData';

/** GET /pending-actions. `status` is PENDING|COMPLETED|REJECTED|all. */
export const usePendingActions = ({ status = 'PENDING', limit = 50 } = {}) => {
  const key = JSON.stringify({ status, limit });
  return useAsyncData(() => listPendingActions({ status, limit }), key);
};

export default usePendingActions;
