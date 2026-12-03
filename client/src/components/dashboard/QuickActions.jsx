import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, ListChecks, Mic, UserPlus } from 'lucide-react';
import { Panel } from '../ui/Panel';

/**
 * The seven shop-floor actions. Four record money (they open the entry sheet
 * with the kind already chosen), three move to a working screen.
 */
const MONEY_ACTIONS = [
  { type: 'ADD_CREDIT', label: 'Add Udhar', icon: ArrowUpRight },
  { type: 'PAYMENT_RECEIVED', label: 'Receive Payment', icon: ArrowDownLeft },
  { type: 'ADD_DEBIT', label: 'Add Money Owed', icon: ArrowDownLeft },
  { type: 'PAYMENT_MADE', label: 'Make Payment', icon: ArrowUpRight },
];

export const QuickActions = ({ onRecord, onAddContact }) => (
  <Panel className="mt-4" aria-labelledby="quick-actions-heading">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      <h2 id="quick-actions-heading" className="text-[13px] font-semibold text-ink">
        Quick Actions
      </h2>

      <div className="flex flex-wrap items-center gap-1.5">
        {MONEY_ACTIONS.map(({ type, label, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => onRecord(type)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/20 px-3 text-[12px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}

        <button
          type="button"
          onClick={onAddContact}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/20 px-3 text-[12px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
        >
          <UserPlus className="size-3.5" aria-hidden="true" />
          Add Contact
        </button>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-3">
        <Link
          to="/pending-actions"
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink"
        >
          <ListChecks className="size-3.5" aria-hidden="true" />
          Pending Actions
        </Link>
        <Link
          to="/voice-logs"
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink"
        >
          <Mic className="size-3.5" aria-hidden="true" />
          Voice Logs
        </Link>
      </div>
    </div>
  </Panel>
);

export default QuickActions;
