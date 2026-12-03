import { LedgerTable } from '../ui/LedgerTable';
import { Panel } from '../ui/Panel';

const COLUMNS = [
  { key: 'date', label: 'Date', className: 'w-[120px]' },
  { key: 'contact', label: 'Contact' },
  { key: 'type', label: 'Type', className: 'w-[120px]' },
  { key: 'amount', label: 'Amount', align: 'right', className: 'w-[140px]' },
];

export const RecentTransactions = () => (
  <Panel className="mt-4 overflow-hidden" aria-labelledby="recent-transactions-heading">
    <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
      <h2 id="recent-transactions-heading" className="text-[14px] font-semibold text-ink">
        Recent transactions
      </h2>
      <span className="text-[11.5px] text-ink/40">No ledger endpoint yet</span>
    </div>
    <LedgerTable
      caption="Recent ledger transactions"
      columns={COLUMNS}
      rows={[]}
      emptyLabel="No transactions available"
      emptyHint="Entries will appear here once the ledger routes and the WhatsApp bot are implemented."
      minHeight="min-h-[188px]"
    />
  </Panel>
);

export default RecentTransactions;
