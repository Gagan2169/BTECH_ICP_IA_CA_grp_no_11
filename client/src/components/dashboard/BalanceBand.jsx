import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatINROrUnavailable, UNAVAILABLE } from '../../lib/currency';
import { Panel } from '../ui/Panel';

const paiseToRupees = (paise) => (typeof paise === 'number' ? paise / 100 : null);

const buildMetrics = (summary, status) => {
  const ready = status === 'ready' && Boolean(summary);
  return [
    {
      key: 'lena',
      label: 'Total Lena',
      note: 'Customers owe you',
      value: ready ? formatINROrUnavailable(paiseToRupees(summary.totalLenaPaise)) : UNAVAILABLE,
      isAvailable: ready,
    },
    {
      key: 'dena',
      label: 'Total Dena',
      note: 'You owe',
      value: ready ? formatINROrUnavailable(paiseToRupees(summary.totalDenaPaise)) : UNAVAILABLE,
      isAvailable: ready,
    },
    {
      key: 'customers',
      label: 'Total customers',
      note: 'Active khata contacts',
      value: ready ? String(summary.totalContacts) : UNAVAILABLE,
      isAvailable: ready,
    },
    {
      key: 'today',
      label: 'Transactions today',
      note: 'Since midnight',
      value: ready ? String(summary.today?.count ?? 0) : UNAVAILABLE,
      isAvailable: ready,
    },
  ];
};

export const BalanceBand = ({ summary, status, error, onRetry }) => {
  const metrics = buildMetrics(summary, status);
  const footer =
    status === 'error' ? (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-scarlet-deep">{error ?? 'Balances could not be loaded.'}</span>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
          >
            Retry
          </button>
        ) : null}
      </span>
    ) : status === 'loading' ? (
      'Reading balances…'
    ) : (
      'Calculated from every entry recorded on this account.'
    );

  return (
    <Panel className="mt-4 overflow-hidden" aria-labelledby="balances-heading">
      <h2 id="balances-heading" className="sr-only">Ledger balances</h2>
      <div className="grid divide-y divide-rule sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-[1fr_1fr_0.62fr_0.78fr]">
        {metrics.map(({ key, label, note, value, isAvailable }) => (
          <div key={key} className="px-5 py-4 lg:px-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="block text-[13px] font-semibold text-ink">{label}</span>
                <span className="mt-0.5 block text-[11px] text-ink/40">{note}</span>
              </div>
              {key === 'today' ? (
                <Link
                  to="/ledger?range=today"
                  aria-label="Open today's transactions"
                  className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full border border-rule bg-paper px-2 text-[10.5px] font-semibold text-ink/70 transition-colors hover:bg-paper-soft hover:text-ink"
                >
                  Open <ArrowUpRight className="size-3" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
            <p
              className={`mt-2.5 text-[28px] font-semibold leading-none tabular-nums ${
                isAvailable ? 'text-ink' : 'text-ink/25'
              }`}
            >
              {value}
            </p>
          </div>
        ))}
      </div>
      <p className="border-t border-rule px-5 py-2.5 text-[11.5px] text-ink/40 lg:px-6">{footer}</p>
    </Panel>
  );
};

export default BalanceBand;
