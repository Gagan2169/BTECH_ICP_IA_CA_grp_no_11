import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { EntrySheet } from '../components/ledger/EntrySheet';
import { Amount } from '../components/ui/Amount';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorNotice } from '../components/ui/ErrorNotice';
import { Pagination } from '../components/ui/Pagination';
import { Panel } from '../components/ui/Panel';
import { SkeletonRows } from '../components/ui/Skeleton';
import { TRANSACTION_FILTERS, transactionType } from '../constants/ledger';
import { useLedgerSearch } from '../hooks/useLedgerSearch';
import { formatDateTime, indiaDateBoundary, toIndiaDateInputValue } from '../lib/date';
import { formatPaise, parseRupeesToPaise } from '../lib/money';

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

export const LedgerPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialToday = searchParams.get('range') === 'today' ? toIndiaDateInputValue() : '';
  const [search, setSearch] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState(initialToday);
  const [to, setTo] = useState(initialToday);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);

  const amountPaise = amount.trim() ? parseRupeesToPaise(amount) : '';
  const amountInvalid = amount.trim() !== '' && !amountPaise;

  const { data, status, error, reload } = useLedgerSearch({
    search,
    type,
    amountPaise: amountPaise ?? '',
    from: indiaDateBoundary(from, 'start'),
    to: indiaDateBoundary(to, 'end'),
    sort,
    page,
    limit: 20,
  });

  const entries = data?.entries ?? [];
  const isLoading = status === 'loading';
  const hasFilters = Boolean(search || amount || type || from || to || sort !== 'newest');

  const resetFilters = () => {
    setSearch('');
    setAmount('');
    setType('');
    setFrom('');
    setTo('');
    setSort('newest');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const update = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every transaction across all customers, newest first."
        actions={
          <Button size="sm" onClick={() => setSheetOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Record transaction
          </Button>
        }
      />

      <Panel className="mt-5 overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-rule px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-end gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/35"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => update(setSearch)(event.target.value)}
                placeholder="Customer name or phone"
                aria-label="Search transactions by customer"
                className="h-9 w-full rounded-container border border-rule bg-paper pl-9 pr-3 text-[13px] text-ink outline-hidden placeholder:text-ink/35 focus:border-ink"
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink/40">
                Amount ₹
              </span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) => update(setAmount)(event.target.value)}
                placeholder="Exact"
                aria-label="Filter by exact amount in rupees"
                className={`h-9 w-[104px] rounded-container border bg-paper px-2.5 text-[13px] tabular-nums text-ink outline-hidden focus:border-ink ${
                  amountInvalid ? 'border-scarlet' : 'border-rule'
                }`}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink/40">Type</span>
              <select
                value={type}
                onChange={(event) => update(setType)(event.target.value)}
                aria-label="Filter by transaction type"
                className="h-9 rounded-container border border-rule bg-paper px-2 text-[12.5px] text-ink outline-hidden focus:border-ink"
              >
                {TRANSACTION_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink/40">From</span>
              <input
                type="date"
                value={from}
                onChange={(event) => update(setFrom)(event.target.value)}
                aria-label="Transactions from date"
                className="h-9 rounded-container border border-rule bg-paper px-2 text-[12.5px] tabular-nums text-ink outline-hidden focus:border-ink"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink/40">To</span>
              <input
                type="date"
                value={to}
                onChange={(event) => update(setTo)(event.target.value)}
                aria-label="Transactions until date"
                className="h-9 rounded-container border border-rule bg-paper px-2 text-[12.5px] tabular-nums text-ink outline-hidden focus:border-ink"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink/40">Sort</span>
              <select
                value={sort}
                onChange={(event) => update(setSort)(event.target.value)}
                aria-label="Sort order"
                className="h-9 rounded-container border border-rule bg-paper px-2 text-[12.5px] text-ink outline-hidden focus:border-ink"
              >
                {SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 text-[12px] font-semibold text-ink/55 underline decoration-ink/25 underline-offset-2 hover:text-ink"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {amountInvalid ? (
            <p className="text-[11.5px] text-scarlet-deep" role="alert">
              Enter a rupee amount such as 500 or 250.50.
            </p>
          ) : null}
        </div>

        {error ? <ErrorNotice message={error} onRetry={reload} className="border-x-0 border-t-0" /> : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className="sr-only">All ledger transactions</caption>
            <thead>
              <tr className="bg-paper-soft">
                <th scope="col" className="w-[168px] border-b border-rule px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  Date
                </th>
                <th scope="col" className="border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Customer
                </th>
                <th scope="col" className="w-[150px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Type
                </th>
                <th scope="col" className="border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Note
                </th>
                <th scope="col" className="w-[128px] border-b border-rule px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <SkeletonRows rows={8} columns={5} columnWidths={['80%', '70%', '60%', '72%', '48%']} />
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-0">
                    <EmptyState
                      label={hasFilters ? 'No matching transactions' : 'No transactions yet'}
                      hint={
                        hasFilters
                          ? 'Widen the date range or clear the filters.'
                          : 'Transactions recorded here or through WhatsApp will be listed newest first.'
                      }
                      action={
                        hasFilters ? (
                          <Button size="sm" variant="secondary" onClick={resetFilters}>
                            Clear filters
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => setSheetOpen(true)}>
                            Record transaction
                          </Button>
                        )
                      }
                    />
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={`border-b border-rule last:border-0 ${
                      entry.type === 'REVERSAL' ? 'bg-paper-soft' : ''
                    }`}
                  >
                    <td className="px-4 py-3 text-[12px] tabular-nums text-ink/55 sm:px-5">
                      {formatDateTime(entry.date) ?? '—'}
                    </td>
                    <td className="px-3 py-3">
                      {entry.contactId ? (
                        <Link
                          to={`/contacts/${entry.contactId}`}
                          className="text-[13px] font-medium text-ink underline-offset-2 hover:underline"
                        >
                          {entry.contactName ?? 'Customer'}
                        </Link>
                      ) : (
                        <span className="text-[13px] text-ink/50">—</span>
                      )}
                      <span className="mt-0.5 block text-[11px] tabular-nums text-ink/35">
                        {entry.contactPhone || ''}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12.5px] text-ink/75">
                      {entry.type === 'REVERSAL' ? 'Reversal' : transactionType(entry.type).label}
                    </td>
                    <td className="max-w-[240px] px-3 py-3 text-[12.5px] text-ink/55">
                      <span className="line-clamp-2">{entry.note || '—'}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] font-semibold sm:px-5">
                      <Amount paise={entry.amountPaise} direction={entry.direction} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && data.total > 0 ? (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            hasMore={data.hasMore}
            onPage={setPage}
          />
        ) : null}
      </Panel>

      <EntrySheet open={sheetOpen} onClose={() => setSheetOpen(false)} onRecorded={reload} />
    </>
  );
};

export default LedgerPage;
