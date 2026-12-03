import { createContext, useContext } from 'react';
import { useConnectionHealth } from '../hooks/useConnectionHealth';

const ConnectionContext = createContext(null);

/**
 * Keeps one health-check result for the whole app so the sidebar, dashboard,
 * inventory pages and Settings never disagree about the backend state.
 */
export const ConnectionProvider = ({ children }) => {
  const connection = useConnectionHealth();

  return <ConnectionContext.Provider value={connection}>{children}</ConnectionContext.Provider>;
};

export const useConnection = () => {
  const context = useContext(ConnectionContext);

  if (!context) {
    throw new Error('useConnection must be used inside a ConnectionProvider');
  }

  return context;
};
