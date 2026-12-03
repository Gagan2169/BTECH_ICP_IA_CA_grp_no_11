import { listContacts } from '../lib/contactsApi';
import { useAsyncData } from './useAsyncData';

/** GET /contacts with search, balance side and sort. */
export const useContacts = ({ search = '', side = '', sort = '', includeInactive = false } = {}) => {
  const key = JSON.stringify({ search, side, sort, includeInactive });

  return useAsyncData(
    () => listContacts({ search, side, sort, includeInactive }),
    key,
  );
};

export default useContacts;
