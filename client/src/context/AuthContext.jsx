<<<<<<< HEAD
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
=======
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, OWNER_STORAGE_KEY, TOKEN_STORAGE_KEY } from '../lib/api';

const AuthContext = createContext(null);

const readStoredOwner = () => {
  try {
    const raw = localStorage.getItem(OWNER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [owner, setOwner] = useState(readStoredOwner);
  const [isLoading, setIsLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const persistSession = useCallback((nextToken, nextOwner) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    localStorage.setItem(OWNER_STORAGE_KEY, JSON.stringify(nextOwner));
    setToken(nextToken);
    setOwner(nextOwner);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(OWNER_STORAGE_KEY);
    setToken(null);
    setOwner(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('munim:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('munim:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    authApi
      .me()
      .then((data) => {
        if (cancelled) return;
        const resolvedOwner = data?.owner ?? data;
        setOwner(resolvedOwner);
        localStorage.setItem(OWNER_STORAGE_KEY, JSON.stringify(resolvedOwner));
      })
      .catch((error) => {
        if (cancelled) return;
        if (error?.response?.status === 401) {
          logout();
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
      });

    return () => {
      cancelled = true;
    };
<<<<<<< HEAD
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
=======
  }, [token, logout]);

  const login = useCallback(
    async ({ email, password }) => {
      const data = await authApi.login({ email, password });
      persistSession(data.token, data.owner);
      return data;
    },
    [persistSession],
  );

  const signup = useCallback(
    async ({ name, email, password }) => {
      const data = await authApi.signup({ name, email, password });
      persistSession(data.token, data.owner);
      return data;
    },
    [persistSession],
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        owner,
        isAuthenticated: Boolean(token),
        isLoading,
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
};
