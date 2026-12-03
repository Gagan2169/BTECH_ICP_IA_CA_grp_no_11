import { formatINROrUnavailable } from '../../lib/currency';
import { formatDateTime } from '../../lib/date';
import { ENTRY_TYPE_META, paiseToRupees } from '../../lib/ledgerFormat';
import { LedgerTable } from '../ui/LedgerTable';
import { Panel } from '../ui/Panel';

const COLUMNS = [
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

export default RecentTransactions;
