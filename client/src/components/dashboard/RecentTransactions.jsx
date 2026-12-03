import { Link } from 'react-router-dom';
import { entryTypeLabel } from '../../constants/entryTypes';
import { formatShortDate } from '../../lib/date';
import { Amount } from '../ui/Amount';
import { LedgerTable } from '../ui/LedgerTable';
import { Panel } from '../ui/Panel';

const COLUMNS = [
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
            View transactions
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
