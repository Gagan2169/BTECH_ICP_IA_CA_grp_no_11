import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL, DATABASE_HEALTH_PATH, HEALTH_PATH, api } from '../lib/api';
import { describeApiError } from '../lib/apiError';

const INITIAL_STATE = {
  /** 'idle' | 'checking' | 'connected' | 'disconnected' */
  status: 'idle',
  /** message returned by the API, verbatim */
  message: null,
  checkedAt: null,
  /** { state, isConnected, database, host } or null */
  database: null,
  error: null,
  /** details of the most recent attempt, for the request drawer */
  request: null,
};

/**
 * Owns the only network call this build makes: GET /health plus the database
 * probe. Every value is either reported by the API or absent — nothing is
 * simulated.
 */
export const useConnectionHealth = () => {
  const [state, setState] = useState(INITIAL_STATE);
  const inFlight = useRef(false);

  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;

    const checkedAt = new Date();
    setState((previous) => ({ ...previous, status: 'checking', checkedAt, error: null }));

    const startedAt = performance.now();

    try {
      const response = await api.get(HEALTH_PATH);
      const durationMs = Math.round(performance.now() - startedAt);

      let database = null;
      try {
        const databaseResponse = await api.get(DATABASE_HEALTH_PATH);
        database = databaseResponse.data?.data ?? null;
      } catch (databaseError) {
        // The API is up but cannot report a database connection. Keep the
        // failure visible instead of pretending the probe passed.
        database = {
          state: 'unavailable',
          isConnected: false,
          database: null,
          host: null,
          probeError: describeApiError(databaseError),
        };
      }

      setState({
        status: response.data?.success ? 'connected' : 'disconnected',
        message: response.data?.message ?? null,
        checkedAt,
        database,
        error: null,
        request: {
          method: 'GET',
          url: `${API_BASE_URL}${HEALTH_PATH}`,
          httpStatus: response.status,
          durationMs,
          checkedAt,
        },
      });
    } catch (error) {
      setState({
        status: 'disconnected',
        message: null,
        checkedAt,
        database: null,
        error: describeApiError(error),
        request: {
          method: 'GET',
          url: `${API_BASE_URL}${HEALTH_PATH}`,
          httpStatus: error.response?.status ?? null,
          durationMs: Math.round(performance.now() - startedAt),
          checkedAt,
        },
      });
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  return { ...state, check };
};
