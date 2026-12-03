import { getContact } from '../lib/contactsApi';
import { getContactEntries } from '../lib/ledgerApi';
import { useAsyncData } from './useAsyncData';

/**
 * One customer's book: identity, lifetime totals and a page of entries.
 * Contact and history are fetched together so the plaque and the table never
 * disagree about the balance.
 */
export const useContactLedger = (contactId, { page = 1, limit = 25, type = '' } = {}) => {
  const key = JSON.stringify({ contactId, page, limit, type });

  const query = useAsyncData(async () => {
    const [contact, ledger] = await Promise.all([
      getContact(contactId),
      getContactEntries(contactId, { page, limit, type }),
    ]);
    return { contact, ledger };
  }, key, { enabled: Boolean(contactId) });

  return {
    ...query,
    contact: query.data?.contact ?? null,
    ledger: query.data?.ledger ?? null,
  };
};

export default useContactLedger;
