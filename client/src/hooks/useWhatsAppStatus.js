import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { describeApiError } from '../lib/apiError';
import {
  cancelPairing as cancelPairingRequest,
  connectWhatsApp,
  fetchWhatsAppQr,
  fetchWhatsAppStatus,
  logoutWhatsApp,
  requestPairingCode,
} from '../lib/whatsappApi';

const POLL_MS = 3000;

/**
 * Keeps the connection screen honest:
 *  - polls the real status every 3 s, but only until the bot is connected,
 *  - reloads the QR whenever WhatsApp rotates it,
 *  - exposes connect / pair / cancel-pairing / disconnect.
 *
 * The interval is cleared on unmount, so leaving the screen stops all polling.
 */
export const useWhatsAppStatus = () => {
  const [status, setStatus] = useState(null);
  const [qr, setQr] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  // Latest snapshot, readable from the interval without re-creating it.
  const statusRef = useRef(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoading(true);

    try {
      const next = await fetchWhatsAppStatus();
      statusRef.current = next;
      setStatus(next);
      setError(null);
      return next;
    } catch (loadError) {
      statusRef.current = null;
      setError(describeApiError(loadError));
      return null;
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();

    const timer = setInterval(() => {
      // Stop polling as soon as the bot reports a live connection.
      if (statusRef.current?.status === 'ready') return;
      load({ silent: true });
    }, POLL_MS);

    return () => clearInterval(timer);
  }, [load]);

  // WhatsApp rotates the QR roughly every 20 seconds; follow it.
  const qrKey = `${status?.qrAvailable}-${status?.qrGeneratedAt}`;

  useEffect(() => {
    if (!status?.qrAvailable) {
      setQr(null);
      return undefined;
    }

    let cancelled = false;

    fetchWhatsAppQr()
      .then((data) => {
        if (!cancelled) setQr(data.qr);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });

    return () => {
      cancelled = true;
    };
  }, [qrKey, status?.qrAvailable]);

  const run = useCallback(
    async (action) => {
      setIsBusy(true);
      setError(null);

      try {
        const result = await action();
        await load({ silent: true });
        return result;
      } catch (actionError) {
        setError(describeApiError(actionError));
        throw actionError;
      } finally {
        setIsBusy(false);
      }
    },
    [load],
  );

  const connect = useCallback(() => run(() => connectWhatsApp()), [run]);
  const disconnect = useCallback(() => run(() => logoutWhatsApp()), [run]);
  const cancelPairing = useCallback(() => run(() => cancelPairingRequest()), [run]);

  const pair = useCallback(
    async (phoneNumber) => {
      try {
        return await run(() => requestPairingCode(phoneNumber));
      } catch (pairError) {
        // First click before the client exists: start it, then try once more.
        if (pairError?.response?.data?.error?.code === 'WHATSAPP_NOT_STARTED') {
          await run(() => connectWhatsApp());
          await new Promise((resolve) => setTimeout(resolve, 4000));
          return run(() => requestPairingCode(phoneNumber));
        }
        throw pairError;
      }
    },
    [run],
  );

  return useMemo(
    () => ({
      status,
      qr,
      isLoading,
      isBusy,
      error,
      connect,
      disconnect,
      pair,
      cancelPairing,
      refresh: load,
    }),
    [status, qr, isLoading, isBusy, error, connect, disconnect, pair, cancelPairing, load],
  );
};

export default useWhatsAppStatus;
