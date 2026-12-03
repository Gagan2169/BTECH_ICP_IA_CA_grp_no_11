import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { describeApiError } from '../lib/apiError';

const INITIAL = { status: 'loading', summary: null, error: null };

/**
 * Loads GET /dashboard for the signed-in owner. Amounts arrive as integer
 * paise; conversion to rupees happens at the edge, in the components.
 */
export const useDashboardSummary = () => {
  const [state, setState] = useState(INITIAL);

  const load = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'loading', error: null }));

    try {
      const { data } = await api.get('/dashboard');
      setState({ status: 'ready', summary: data.data, error: null });
    } catch (error) {
      setState({ status: 'error', summary: null, error: describeApiError(error) });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
};

export default useDashboardSummary;
