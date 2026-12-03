import { formatINROrUnavailable, UNAVAILABLE } from '../../lib/currency';
<<<<<<< HEAD
import { Panel } from '../ui/Panel';

/**
 * Lena and Dena are two halves of one book, so they share a band.
 * Values come from GET /dashboard as integer paise; while the request is in
 * flight the figure is unavailable, never a made-up zero.
 */
const paiseToRupees = (paise) => (typeof paise === 'number' ? paise / 100 : null);

const buildMetrics = (summary, status) => {
  const isReady = status === 'ready' && Boolean(summary);

  return [
=======
import { paiseToRupees } from '../../lib/ledgerFormat';
import { Panel } from '../ui/Panel';

export const BalanceBand = ({ summary, loading, error }) => {
  const hasData = Boolean(summary) && !error;

  const metrics = [
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    {
      key: 'lena',
      label: 'Total Lena',
      note: 'Customers owe you',
<<<<<<< HEAD
      value: isReady ? formatINROrUnavailable(paiseToRupees(summary.totalLenaPaise)) : UNAVAILABLE,
      isAvailable: isReady,
=======
      value: hasData ? formatINROrUnavailable(paiseToRupees(summary.totalLenaPaise)) : UNAVAILABLE,
      valueClass: hasData ? 'text-[#15803D]' : 'text-ink/25',
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    },
    {
      key: 'dena',
      label: 'Total Dena',
      note: 'You owe',
<<<<<<< HEAD
      value: isReady ? formatINROrUnavailable(paiseToRupees(summary.totalDenaPaise)) : UNAVAILABLE,
      isAvailable: isReady,
=======
      value: hasData ? formatINROrUnavailable(paiseToRupees(summary.totalDenaPaise)) : UNAVAILABLE,
      valueClass: hasData ? 'text-[#B91C1C]' : 'text-ink/25',
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    },
    {
      key: 'customers',
      label: 'Total customers',
      note: 'Active khata contacts',
<<<<<<< HEAD
      value: isReady ? String(summary.totalContacts) : UNAVAILABLE,
      isAvailable: isReady,
    },
    {
      key: 'today',
      label: 'Transactions today',
      note: 'Since midnight',
      value: isReady ? String(summary.today?.count ?? 0) : UNAVAILABLE,
      isAvailable: isReady,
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
=======
      value: hasData ? String(summary.totalContacts ?? 0) : UNAVAILABLE,
      valueClass: hasData ? 'text-ink' : 'text-ink/25',
    },
  ];
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

  return (
    <Panel className="mt-4 overflow-hidden" aria-labelledby="balances-heading">
      <h2 id="balances-heading" className="sr-only">
        Ledger balances
      </h2>
<<<<<<< HEAD

      <div className="grid divide-y divide-rule sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-[1fr_1fr_0.62fr_0.78fr]">
        {metrics.map(({ key, label, note, value, isAvailable }) => (
=======
      <div className="grid divide-y divide-rule sm:grid-cols-[1fr_1fr_0.62fr] sm:divide-x sm:divide-y-0">
        {metrics.map(({ key, label, note, value, valueClass }) => (
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
          <div key={key} className="px-5 py-4 lg:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="text-[13px] font-semibold text-ink">{label}</span>
              <span className="text-[11px] text-ink/40">{note}</span>
            </div>
<<<<<<< HEAD
            <p
              className={`mt-2.5 text-[28px] font-semibold leading-none tabular-nums ${
                isAvailable ? 'text-ink' : 'text-ink/25'
              }`}
            >
              {value}
=======
            <p className={`mt-2.5 text-[28px] font-semibold leading-none tabular-nums ${valueClass}`}>
              {loading && !summary ? '…' : value}
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
            </p>
          </div>
        ))}
      </div>
<<<<<<< HEAD

      <p className="border-t border-rule px-5 py-2.5 text-[11.5px] text-ink/40 lg:px-6">{footer}</p>
=======
      <p className="border-t border-rule px-5 py-2.5 text-[11.5px] text-ink/45 lg:px-6">
        {error
          ? error
          : hasData
            ? `Pending actions: ${summary.pendingCount ?? 0}`
            : 'Loading ledger balances…'}
      </p>
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    </Panel>
  );
};

export default BalanceBand;
