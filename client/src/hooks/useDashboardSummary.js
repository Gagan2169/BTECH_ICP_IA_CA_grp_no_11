import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { describeApiError } from '../lib/apiError';

const INITIAL = { status: 'loading', summary: null, error: null };

/**
 * Loads GET /dashboard for the signed-in owner. Amounts arrive as integer
 * paise; conversion to rupees happens at the edge, in the components.
 */
export const useDashboardSummary = () => {
  const [state, setState] = useState(INITIAL);
  const requestInFlightRef = useRef(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    setState((previous) => ({
      ...previous,
      status: silent ? previous.status : previous.summary ? 'refreshing' : 'loading',
      error: silent ? previous.error : null,
    }));

    try {
      const { data } = await api.get('/dashboard');
      setState({ status: 'ready', summary: data.data, error: null });
    } catch (error) {
      setState((previous) => ({
        status: 'error',
        summary: previous.summary,
        error: describeApiError(error),
      }));
    } finally {
      requestInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ silent: true });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  return { ...state, reload: load };
};

export default useDashboardSummary;
