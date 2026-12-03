import { PageHeader } from '../components/layout/PageHeader';
import { LedgerTable } from '../components/ui/LedgerTable';
import { Panel } from '../components/ui/Panel';

const COLUMNS = [
  { key: 'name', label: 'Contact' },
  { key: 'phone', label: 'WhatsApp number', className: 'w-[180px]' },
  { key: 'lena', label: 'Lena', align: 'right', className: 'w-[120px]' },
  { key: 'dena', label: 'Dena', align: 'right', className: 'w-[120px]' },
];

export const ContactsPage = () => (
  <>
    <PageHeader title="Contacts" />

    <Panel className="mt-4 overflow-hidden">
      <LedgerTable
        caption="Khata contacts"
        columns={COLUMNS}
        rows={[]}
        emptyLabel="No contacts yet"
        emptyHint="Contacts are created when the WhatsApp bot reads a voice note and the ledger stores it. Neither is implemented in this build."
        minHeight="min-h-[260px]"
      />
    </Panel>

    <p className="mt-3 text-[11.5px] text-ink/40">
      Total Lena and Total Dena on the dashboard are calculated from these contacts.
    </p>
  </>
);

export default ContactsPage;
