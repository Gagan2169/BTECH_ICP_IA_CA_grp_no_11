import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchMe, login as loginRequest, signup as signupRequest } from '../lib/authApi';
import { setAuthToken } from '../lib/api';
import { clearToken, readToken, writeToken } from '../lib/tokenStorage';

const AuthContext = createContext(null);

/**
 * Owns the signed-in owner and the token. On boot it re-validates a stored
 * token against GET /auth/me, so an expired session never shows a fake screen.
 */
export const AuthProvider = ({ children }) => {
  const [owner, setOwner] = useState(null);
  /** 'loading' | 'anonymous' | 'authenticated' */
  const [status, setStatus] = useState('loading');

  const clearSession = useCallback(() => {
    clearToken();
    setAuthToken(null);
    setOwner(null);
    setStatus('anonymous');
  }, []);

  const startSession = useCallback((session) => {
    writeToken(session.token);
    setAuthToken(session.token);
    setOwner(session.owner);
    setStatus('authenticated');
    return session.owner;
  }, []);

  useEffect(() => {
    const token = readToken();
    if (!token) {
      setStatus('anonymous');
      return undefined;
    }

    setAuthToken(token);
    let cancelled = false;

    fetchMe()
      .then((me) => {
        if (cancelled) return;
        setOwner(me);
        setStatus('authenticated');
      })
      .catch(() => {
        // 401 already fired the global event; any other failure also means we
        // cannot trust this token, so fall back to the sign-in screen.
        if (!cancelled) clearSession();
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('munim:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('munim:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const signIn = useCallback(
    async (credentials) => startSession(await loginRequest(credentials)),
    [startSession],
  );

  const signUp = useCallback(
    async (payload) => startSession(await signupRequest(payload)),
    [startSession],
  );

  const value = useMemo(
    () => ({ owner, status, signIn, signUp, signOut: clearSession }),
    [owner, status, signIn, signUp, clearSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }

  return context;
};
