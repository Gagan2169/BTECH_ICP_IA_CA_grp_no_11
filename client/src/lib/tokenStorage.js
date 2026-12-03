/**
 * The JWT is kept in localStorage so a refresh does not sign the owner out.
 * It is read only here, so swapping to httpOnly cookies later touches one file.
 */
const TOKEN_KEY = 'munim.token';

export const readToken = () => {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const writeToken = (token) => {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Private mode can refuse storage; the session then lives in memory only.
  }
};

export const clearToken = () => {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing to clear.
  }
};
