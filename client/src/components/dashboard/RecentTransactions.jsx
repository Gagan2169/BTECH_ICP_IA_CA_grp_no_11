<<<<<<< HEAD
import { Link } from 'react-router-dom';
import { entryTypeLabel } from '../../constants/entryTypes';
import { formatShortDate } from '../../lib/date';
import { Amount } from '../ui/Amount';
=======
import { formatINROrUnavailable } from '../../lib/currency';
import { formatDateTime } from '../../lib/date';
import { ENTRY_TYPE_META, paiseToRupees } from '../../lib/ledgerFormat';
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
import { LedgerTable } from '../ui/LedgerTable';
import { Panel } from '../ui/Panel';

const COLUMNS = [
<<<<<<< HEAD
  { key: 'date', label: 'Date', className: 'w-[132px]' },
  { key: 'contact', label: 'Contact' },
  { key: 'type', label: 'Type', className: 'w-[140px]' },
  { key: 'amount', label: 'Amount', align: 'right', className: 'w-[130px]' },
];

const toRow = (entry) => (
  <tr key={entry.id} className="border-b border-rule last:border-0">
    <td className="px-5 py-3 text-[12.5px] tabular-nums text-ink/55">
      {formatShortDate(entry.date) ?? '—'}
    </td>
    <td className="px-5 py-3 text-[13px] text-ink">{entry.contactName ?? '—'}</td>
    <td className="px-5 py-3 text-[12.5px] text-ink/55">{entryTypeLabel(entry.type)}</td>
    <td className="px-5 py-3 text-right text-[13px]">
      <Amount paise={entry.amountPaise} direction={entry.direction} />
    </td>
  </tr>
);
=======
  { key: 'date', label: 'Date', className: 'w-[160px]' },
  { key: 'contact', label: 'Contact' },
  { key: 'type', label: 'Type', className: 'w-[150px]' },
  { key: 'amount', label: 'Amount', align: 'right', className: 'w-[140px]' },
];

export const RecentTransactions = ({ transactions = [], loading, error }) => {
  const todayKey = new Date().toDateString();
  const todayCount = transactions.filter((tx) => {
    if (!tx.date) return false;
    return new Date(tx.date).toDateString() === todayKey;
  }).length;

  const rows = transactions.map((tx) => {
    const meta = ENTRY_TYPE_META[tx.type] ?? {
      label: tx.type,
      tone: 'text-ink bg-ink/[0.06]',
    };
    const isPositive = tx.direction > 0;

    return (
      <tr key={tx.id ?? tx._id} className="border-b border-rule last:border-b-0 hover:bg-paper-soft/60">
        <td className="px-5 py-3 text-[12.5px] tabular-nums text-ink/60">
          {tx.date ? formatDateTime(new Date(tx.date)) : '—'}
        </td>
        <td className="px-5 py-3">
          <div className="text-[13.5px] font-medium text-ink">{tx.contactName ?? 'Unknown'}</div>
          {tx.note ? <div className="text-[11.5px] text-ink/45">{tx.note}</div> : null}
        </td>
        <td className="px-5 py-3">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.tone}`}>
            {meta.label}
          </span>
        </td>
        <td
          className={`px-5 py-3 text-right text-[13.5px] font-semibold tabular-nums ${
            isPositive ? 'text-[#15803D]' : 'text-[#B91C1C]'
          }`}
        >
          {isPositive ? '+' : '-'}
          {formatINROrUnavailable(paiseToRupees(tx.amountPaise))}
        </td>
      </tr>
    );
  });

  return (
    <Panel className="mt-4 overflow-hidden" aria-labelledby="recent-transactions-heading">
      <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
        <h2 id="recent-transactions-heading" className="text-[14px] font-semibold text-ink">
          Recent transactions
        </h2>
        <span className="text-[11.5px] text-ink/50">
          {loading
            ? 'Loading…'
            : error
              ? 'Unavailable'
              : `${todayCount} today · ${transactions.length} recent`}
        </span>
      </div>
      <LedgerTable
        caption="Recent ledger transactions"
        columns={COLUMNS}
        rows={rows}
        emptyLabel={error ? 'Could not load transactions' : 'No transactions yet'}
        emptyHint={
          error
            ? error
            : 'Open any contact to record a credit or payment entry, and it will appear here.'
        }
        minHeight="min-h-[188px]"
      />
    </Panel>
  );
};
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

const EMPTY_STATES = {
  loading: { label: 'Reading transactions…', hint: null },
  error: { label: 'Transactions unavailable', hint: 'The dashboard could not be loaded.' },
  ready: {
    label: 'No transactions yet',
    hint: 'Credit and payments you record will be listed here, newest first.',
  },
};

export const RecentTransactions = ({ summary, status }) => {
  const rows = status === 'ready' && summary ? summary.recentTransactions.map(toRow) : [];
  const empty = EMPTY_STATES[status] ?? EMPTY_STATES.loading;
  const meta = status === 'loading' ? 'Loading…' : status === 'error' ? 'Could not load' : null;

  return (
    <Panel className="mt-4 overflow-hidden" aria-labelledby="recent-transactions-heading">
      <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
        <h2 id="recent-transactions-heading" className="text-[14px] font-semibold text-ink">
          Recent transactions
        </h2>
        <span className="flex items-center gap-3">
          {meta ? <span className="text-[11.5px] text-ink/40">{meta}</span> : null}
          <Link
            to="/ledger"
            className="text-[11.5px] font-semibold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink"
          >
            View ledger
          </Link>
        </span>
      </div>

      <LedgerTable
        caption="Recent ledger transactions"
        columns={COLUMNS}
        rows={rows}
        emptyLabel={empty.label}
        emptyHint={empty.hint}
        minHeight="min-h-[188px]"
      />
    </Panel>
  );
};

export default RecentTransactions;
