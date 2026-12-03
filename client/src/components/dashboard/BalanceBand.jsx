import { UNAVAILABLE } from '../../lib/currency';
import { Panel } from '../ui/Panel';

/**
 * Lena and Dena are the two halves of the same book, so they sit in one band
 * rather than two competing cards. No ledger API exists yet, so both values
 * are unavailable — never zero.
 */
const METRICS = [
  { key: 'lena', label: 'Total Lena', note: 'Customers owe you' },
  { key: 'dena', label: 'Total Dena', note: 'You owe' },
  { key: 'customers', label: 'Total customers', note: 'Saved khata contacts' },
];

export const BalanceBand = () => (
  <Panel className="mt-4 overflow-hidden" aria-labelledby="balances-heading">
    <h2 id="balances-heading" className="sr-only">
      Ledger balances
    </h2>
    <div className="grid divide-y divide-rule sm:grid-cols-[1fr_1fr_0.62fr] sm:divide-x sm:divide-y-0">
      {METRICS.map(({ key, label, note }) => (
        <div key={key} className="px-5 py-4 lg:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="text-[13px] font-semibold text-ink">{label}</span>
            <span className="text-[11px] text-ink/40">{note}</span>
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tabular-nums text-ink/25">
            {UNAVAILABLE}
          </p>
        </div>
      ))}
    </div>
    <p className="border-t border-rule px-5 py-2.5 text-[11.5px] text-ink/40 lg:px-6">
      Balances are read from the ledger API, which this build does not expose.
    </p>
  </Panel>
);

export default BalanceBand;
