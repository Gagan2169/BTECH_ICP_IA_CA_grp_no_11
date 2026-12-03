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
export const useAsyncData = (loader, key, { enabled = true } = {}) => {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const load = useCallback(async ({ silent = false } = {}) => {
    setState((previous) => ({
      ...previous,
      status: silent || previous.data ? 'refreshing' : 'loading',
      error: null,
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
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    load();
  }, [key, enabled, load]);

  return { ...state, reload: load };
};

export default useAsyncData;
