import { searchEntries } from '../lib/ledgerApi';
import { useAsyncData } from './useAsyncData';

/**
 * GET /entries. Filters live in component state; amounts are converted to paise
 * by the page before they reach here.
 */
export const useLedgerSearch = ({
  search = '',
  type = '',
  amountPaise = '',
  from = '',
  to = '',
  sort = 'newest',
  page = 1,
  limit = 20,
} = {}) => {
  const key = JSON.stringify({ search, type, amountPaise, from, to, sort, page, limit });

  return useAsyncData(
    () => searchEntries({ search, type, amountPaise, from, to, sort, page, limit }),
    key,
  );
};

export default useLedgerSearch;
