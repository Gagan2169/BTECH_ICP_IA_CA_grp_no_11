import { Link } from 'react-router-dom';
import { Amount } from '../ui/Amount';
import { Panel } from '../ui/Panel';
import { reasonLabel } from '../../constants/pendingReasons';
import { usePendingActions } from '../../hooks/usePendingActions';
import { formatShortDate } from '../../lib/date';

/** The two oldest unresolved commands, with a link to the full queue. */
export const PendingPreview = () => {
  const { data, status } = usePendingActions({ status: 'PENDING', limit: 3 });
  const actions = data?.actions ?? [];

  return (
    <Panel className="overflow-hidden" aria-labelledby="pending-heading">
      <div className="flex items-baseline justify-between gap-2 border-b border-rule px-5 py-3">
        <h2 id="pending-heading" className="text-[13px] font-semibold text-ink">
          Pending actions
        </h2>
        <Link
          to="/pending-actions"
          className="text-[11.5px] font-semibold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink"
        >
          {data?.counts?.PENDING ? `${data.counts.PENDING} to review` : 'Open queue'}
        </Link>
      </div>

      {status === 'loading' ? (
        <div className="px-5 py-4">
          <span className="skeleton-bar block h-3 w-32" />
          <span className="skeleton-bar mt-2.5 block h-3 w-48" />
        </div>
      ) : actions.length === 0 ? (
        <p className="px-5 py-4 text-[12.5px] leading-relaxed text-ink/45">
          Nothing is waiting on you. Commands the AI cannot post appear here.
        </p>
      ) : (
        <ul className="divide-y divide-rule">
          {actions.map((action) => (
            <li key={action.id}>
              <Link
                to={`/pending-actions?focus=${action.id}`}
                className="flex items-baseline justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-paper-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-medium text-ink">
                    {action.proposed.contactName || action.extracted.name || 'Unknown customer'}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-ink/45">
                    {reasonLabel(action.reasonCode)} · {formatShortDate(action.createdAt) ?? '—'}
                  </span>
                </span>
                <span className="shrink-0 text-[12.5px] font-semibold">
                  <Amount paise={action.proposed.amountPaise} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

export default PendingPreview;
