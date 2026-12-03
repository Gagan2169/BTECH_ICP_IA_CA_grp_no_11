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
      });

    return () => {
      cancelled = true;
    };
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
};
