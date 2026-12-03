import { formatINROrUnavailable, UNAVAILABLE } from '../../lib/currency';
import { paiseToRupees } from '../../lib/ledgerFormat';
import { Panel } from '../ui/Panel';

export const BalanceBand = ({ summary, loading, error }) => {
  const hasData = Boolean(summary) && !error;

  const metrics = [
    {
      key: 'lena',
      label: 'Total Lena',
      note: 'Customers owe you',
      value: hasData ? formatINROrUnavailable(paiseToRupees(summary.totalLenaPaise)) : UNAVAILABLE,
      valueClass: hasData ? 'text-[#15803D]' : 'text-ink/25',
    },
    {
      key: 'dena',
      label: 'Total Dena',
      note: 'You owe',
      value: hasData ? formatINROrUnavailable(paiseToRupees(summary.totalDenaPaise)) : UNAVAILABLE,
      valueClass: hasData ? 'text-[#B91C1C]' : 'text-ink/25',
    },
    {
      key: 'customers',
      label: 'Total customers',
      note: 'Active khata contacts',
      value: hasData ? String(summary.totalContacts ?? 0) : UNAVAILABLE,
      valueClass: hasData ? 'text-ink' : 'text-ink/25',
    },
  ];

  return (
    <Panel className="mt-4 overflow-hidden" aria-labelledby="balances-heading">
      <h2 id="balances-heading" className="sr-only">
        Ledger balances
      </h2>
      <div className="grid divide-y divide-rule sm:grid-cols-[1fr_1fr_0.62fr] sm:divide-x sm:divide-y-0">
        {metrics.map(({ key, label, note, value, valueClass }) => (
          <div key={key} className="px-5 py-4 lg:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="text-[13px] font-semibold text-ink">{label}</span>
              <span className="text-[11px] text-ink/40">{note}</span>
            </div>
            <p className={`mt-2.5 text-[28px] font-semibold leading-none tabular-nums ${valueClass}`}>
              {loading && !summary ? '…' : value}
            </p>
          </div>
        ))}
      </div>
      <p className="border-t border-rule px-5 py-2.5 text-[11.5px] text-ink/45 lg:px-6">
        {error
          ? error
          : hasData
            ? `Pending actions: ${summary.pendingCount ?? 0}`
            : 'Loading ledger balances…'}
      </p>
    </Panel>
  );
};

export default BalanceBand;
