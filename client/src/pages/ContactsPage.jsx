import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pencil, Plus, Search } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { ContactFormModal } from '../components/contacts/ContactFormModal';
import { Amount } from '../components/ui/Amount';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorNotice } from '../components/ui/ErrorNotice';
import { FilterTabs } from '../components/ui/FilterTabs';
import { Panel } from '../components/ui/Panel';
import { SkeletonRows } from '../components/ui/Skeleton';
import { balanceDirection, balanceTone, typeLabel } from '../constants/ledger';
import { useContacts } from '../hooks/useContacts';
import { formatShortDate } from '../lib/date';

const SIDE_FILTERS = [
  { value: '', label: 'All' },
  { value: 'lena', label: 'Owe you' },
  { value: 'dena', label: 'You owe' },
  { value: 'settled', label: 'Settled' },
];

const SORT_OPTIONS = [
  { value: 'name', label: 'Name A–Z' },
  { value: 'balance-desc', label: 'Highest balance' },
  { value: 'balance-asc', label: 'Lowest balance' },
];

export const ContactsPage = () => {
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [side, setSide] = useState('');
  const [sort, setSort] = useState('name');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const { data, status, error, reload } = useContacts({ search, side, sort, includeInactive });
  const contacts = data?.contacts ?? [];
  const isLoading = status === 'loading';
  const isFiltered = Boolean(search || side || includeInactive);

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (contact) => {
    setEditing(contact);
    setFormOpen(true);
  };

  const openLedger = (contact) => navigate(`/contacts/${contact.id}`);

  return (
    <>
      <PageHeader
        title="Contacts"
        description="Every customer in this khata, with what they owe you and what happened last."
        actions={
          <Button size="sm" onClick={openAdd}>
            <Plus className="size-4" aria-hidden="true" />
            Add Contact
          </Button>
        }
      />

      <Panel className="mt-5 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-rule px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/35"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name or phone"
                aria-label="Search contacts by name or phone"
                className="h-9 w-full rounded-container border border-rule bg-paper pl-9 pr-3 text-[13px] text-ink outline-hidden placeholder:text-ink/35 focus:border-ink"
              />
            </div>

            <label className="flex items-center gap-2 text-[12px] text-ink/55">
              <span className="sr-only sm:not-sr-only">Sort</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="h-9 rounded-container border border-rule bg-paper px-2 text-[12.5px] text-ink outline-hidden focus:border-ink"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[12px] text-ink/55">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(event) => setIncludeInactive(event.target.checked)}
                className="size-3.5 accent-ink"
              />
              Archived
            </label>
          </div>

          <FilterTabs
            options={SIDE_FILTERS}
            value={side}
            onChange={setSide}
            label="Balance direction"
          />
        </div>

        {error ? <ErrorNotice message={error} onRetry={reload} className="border-x-0 border-t-0" /> : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <caption className="sr-only">Khata contacts with current balances</caption>
            <thead>
              <tr className="bg-paper-soft">
                <th scope="col" className="border-b border-rule px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  Customer
                </th>
                <th scope="col" className="w-[160px] border-b border-rule px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Balance
                </th>
                <th scope="col" className="hidden w-[220px] border-b border-rule px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 md:table-cell">
                  Last transaction
                </th>
                <th scope="col" className="w-[52px] border-b border-rule px-3 py-2.5">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <SkeletonRows rows={6} columns={4} columnWidths={['62%', '48%', '70%', '40%']} />
              ) : contacts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-0">
                    <EmptyState
                      label={isFiltered ? 'No customers match these filters' : 'No contacts yet'}
                      hint={
                        isFiltered
                          ? 'Clear the search or choose All.'
                          : 'Add the customers you give udhaar to. Balances appear once you record a transaction.'
                      }
                      action={
                        isFiltered ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setSearch('');
                              setSide('');
                              setIncludeInactive(false);
                            }}
                          >
                            Clear filters
                          </Button>
                        ) : (
                          <Button size="sm" onClick={openAdd}>
                            Add Contact
                          </Button>
                        )
                      }
                    />
                  </td>
                </tr>
              ) : (
                contacts.map((contact) => (
                  <tr
                    key={contact.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => openLedger(contact)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openLedger(contact);
                      }
                    }}
                    className="cursor-pointer border-b border-rule transition-colors last:border-0 hover:bg-paper-soft focus:bg-paper-soft focus:outline-hidden"
                  >
                    <td className="px-4 py-3 sm:px-5">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <Link
                          to={`/contacts/${contact.id}`}
                          onClick={(event) => event.stopPropagation()}
                          className="text-[13.5px] font-medium text-ink underline-offset-2 hover:underline"
                        >
                          {contact.name}
                        </Link>
                        {!contact.isActive ? (
                          <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink/35">
                            Archived
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] tabular-nums text-ink/40">
                        {contact.phone || 'No phone saved'}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <span className="block text-[13.5px] font-semibold">
                        <Amount paise={contact.balancePaise} />
                      </span>
                      <span className={`mt-0.5 block text-[11px] ${balanceTone(contact.balancePaise)}`}>
                        {balanceDirection(contact.balancePaise)}
                      </span>
                    </td>

                    <td className="hidden px-5 py-3 md:table-cell">
                      {contact.lastEntry ? (
                        <>
                          <span className="block text-[12.5px] text-ink/70">
                            {contact.lastEntry.type === 'REVERSAL'
                              ? 'Reversal'
                              : typeLabel(contact.lastEntry.type)}
                          </span>
                          <span className="mt-0.5 block text-[11.5px] tabular-nums text-ink/40">
                            <Amount paise={contact.lastEntry.amountPaise} /> ·{' '}
                            {formatShortDate(contact.lastEntry.date) ?? '—'}
                          </span>
                        </>
                      ) : (
                        <span className="text-[12px] text-ink/30">No transactions</span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openEdit(contact);
                        }}
                        aria-label={`Edit ${contact.name}`}
                        className="grid size-8 place-items-center rounded-full text-ink/40 transition-colors hover:bg-disc hover:text-ink"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!isLoading && contacts.length > 0 ? (
          <p className="border-t border-rule px-4 py-2.5 text-[11.5px] tabular-nums text-ink/40 sm:px-5">
            {contacts.length} {contacts.length === 1 ? 'customer' : 'customers'}
            {isFiltered ? ' matching these filters' : ''}
          </p>
        ) : null}
      </Panel>

      <ContactFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        contact={editing}
        onSaved={reload}
      />
    </>
  );
};

export default ContactsPage;
