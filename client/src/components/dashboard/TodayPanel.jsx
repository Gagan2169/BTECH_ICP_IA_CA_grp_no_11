import { formatPaise } from '../../lib/money';
import { Panel } from '../ui/Panel';

const CELLS = [
  { key: 'creditPaise', label: 'Udhar given' },
  { key: 'receivedPaise', label: 'Payments in' },
  { key: 'debitPaise', label: 'Udhar taken' },
  { key: 'madePaise', label: 'Payments out' },
];

/** Today's activity, counted since midnight in the shop's timezone. */
export const TodayPanel = ({ summary, status }) => {
  const isReady = status === 'ready' && Boolean(summary?.today);
  const today = summary?.today;

  return (
    <Panel className="overflow-hidden" aria-labelledby="today-heading">
      <div className="flex items-baseline justify-between gap-2 border-b border-rule px-5 py-3">
        <h2 id="today-heading" className="text-[13px] font-semibold text-ink">
          Today
        </h2>
        <span className="text-[11.5px] tabular-nums text-ink/45">
          {isReady ? `${today.count} ${today.count === 1 ? 'transaction' : 'transactions'}` : 'Loading…'}
        </span>
      </div>

      <dl className="grid grid-cols-2 divide-rule">
        {CELLS.map((cell, index) => (
          <div
            key={cell.key}
            className={`px-5 py-3 ${index < 2 ? 'border-b border-rule' : ''} ${index % 2 === 0 ? 'border-r border-rule' : ''}`}
          >
            <dt className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-ink/40">
              {cell.label}
            </dt>
            <dd className="mt-1 text-[15px] font-semibold tabular-nums text-ink">
              {isReady ? formatPaise(today[cell.key]) ?? '—' : <span className="skeleton-bar block h-4 w-16" />}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
};

export default TodayPanel;
