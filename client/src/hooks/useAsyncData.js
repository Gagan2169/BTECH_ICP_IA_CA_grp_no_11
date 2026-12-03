import { useCallback, useEffect, useRef, useState } from 'react';
import { describeApiError } from '../lib/apiError';

/**
 * One loader for every screen. `key` is a string that changes when the request
 * parameters change; the loader itself is read from a ref so an inline arrow
 * does not re-run the effect on every render.
 *
 * status: 'loading' (first load) | 'refreshing' (reload with data on screen)
 *       | 'ready' | 'error'
 */
export const useAsyncData = (loader, key, { enabled = true, refreshMs = 0 } = {}) => {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const loaderRef = useRef(loader);
  const requestInFlightRef = useRef(false);
  loaderRef.current = loader;

  const load = useCallback(async ({ silent = false } = {}) => {
    if (requestInFlightRef.current) return null;
    requestInFlightRef.current = true;
    setState((previous) => ({
      ...previous,
      status: silent ? previous.status : previous.data ? 'refreshing' : 'loading',
      error: silent ? previous.error : null,
    }));

    try {
      const data = await loaderRef.current();
      setState({ status: 'ready', data, error: null });
      return data;
    } catch (error) {
      setState((previous) => ({
        status: 'error',
        data: previous.data,
        error: describeApiError(error),
      }));
      return null;
    } finally {
      requestInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    load();
    if (refreshMs < 1) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ silent: true });
    }, refreshMs);
    return () => window.clearInterval(timer);
  }, [key, enabled, load, refreshMs]);

  return { ...state, reload: load };
};

export default useAsyncData;
