import { PageHeader } from '../components/layout/PageHeader';
import { LedgerTable } from '../components/ui/LedgerTable';
import { Panel } from '../components/ui/Panel';

const COLUMNS = [
  { key: 'action', label: 'Action' },
  { key: 'contact', label: 'Contact', className: 'w-[180px]' },
  { key: 'created', label: 'Created', className: 'w-[140px]' },
  { key: 'state', label: 'State', align: 'right', className: 'w-[130px]' },
];

export const PendingActionsPage = () => (
  <>
    <PageHeader title="Pending Actions" />

    <Panel className="mt-4 overflow-hidden">
      <LedgerTable
        caption="Actions awaiting confirmation"
        columns={COLUMNS}
        rows={[]}
        emptyLabel="No pending actions"
        emptyHint="Entries that the bot cannot post confidently will queue here for you to confirm or discard."
        minHeight="min-h-[260px]"
      />
    </Panel>

    <p className="mt-3 text-[11.5px] text-ink/40">
      Confirming and discarding are not implemented yet.
    </p>
  </>
);

export default PendingActionsPage;
