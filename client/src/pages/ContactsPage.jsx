<<<<<<< HEAD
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
=======
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { LedgerTable } from '../components/ui/LedgerTable';
import { Panel } from '../components/ui/Panel';
import { contactsApi } from '../lib/api';
import { describeApiError } from '../lib/apiError';
import { formatINROrUnavailable } from '../lib/currency';
import { paiseToRupees } from '../lib/ledgerFormat';

const COLUMNS = [
  { key: 'name', label: 'Contact' },
  { key: 'phone', label: 'WhatsApp number', className: 'w-[180px]' },
  { key: 'lena', label: 'Lena', align: 'right', className: 'w-[120px]' },
  { key: 'dena', label: 'Dena', align: 'right', className: 'w-[120px]' },
  { key: 'action', label: '', align: 'right', className: 'w-[100px]' },
];

export const ContactsPage = () => {
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAliases, setNewAliases] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  const fetchContacts = useCallback(async (query = '') => {
    setLoading(true);
    setError(null);
    try {
      const params = query.trim() ? { search: query.trim() } : {};
      const data = await contactsApi.list(params);
      const list = Array.isArray(data) ? data : data?.contacts ?? [];
      setContacts(list);
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchContacts(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, fetchContacts]);

  const handleCreateContact = async (e) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const payload = { name: newName.trim() };
      if (newPhone.trim()) payload.phone = newPhone.trim();
      const aliases = newAliases
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (aliases.length > 0) payload.aliases = aliases;

      await contactsApi.create(payload);
      setNewName('');
      setNewPhone('');
      setNewAliases('');
      setShowAddForm(false);
      fetchContacts(search);
    } catch (err) {
      setCreateError(describeApiError(err));
    } finally {
      setCreating(false);
    }
  };

  const rows = contacts.map((contact) => {
    const id = contact.id ?? contact._id;
    const balance = Number(contact.balancePaise ?? 0);
    const lenaPaise = balance > 0 ? balance : 0;
    const denaPaise = balance < 0 ? Math.abs(balance) : 0;

    return (
      <tr key={id} className="border-b border-rule last:border-b-0 hover:bg-paper-soft/60">
        <td className="px-5 py-3">
          <Link to={`/contacts/${id}`} className="font-semibold text-ink hover:underline">
            {contact.name}
          </Link>
          {Array.isArray(contact.aliases) && contact.aliases.length > 0 ? (
            <div className="text-[11.5px] text-ink/45">
              Also: {contact.aliases.join(', ')}
            </div>
          ) : null}
        </td>
        <td className="px-5 py-3 font-mono text-[12.5px] text-ink/65">
          {contact.phone || '—'}
        </td>
        <td className="px-5 py-3 text-right text-[13.5px] font-semibold tabular-nums text-[#15803D]">
          {lenaPaise > 0 ? formatINROrUnavailable(paiseToRupees(lenaPaise)) : '—'}
        </td>
        <td className="px-5 py-3 text-right text-[13.5px] font-semibold tabular-nums text-[#B91C1C]">
          {denaPaise > 0 ? formatINROrUnavailable(paiseToRupees(denaPaise)) : '—'}
        </td>
        <td className="px-5 py-3 text-right">
          <Link
            to={`/contacts/${id}`}
            className="text-[12.5px] font-semibold text-ink/70 hover:text-ink"
          >
            Open khata →
          </Link>
        </td>
      </tr>
    );
  });
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

  return (
    <>
      <PageHeader
        title="Contacts"
<<<<<<< HEAD
        description="Every customer in this khata, with what they owe you and what happened last."
        actions={
          <Button size="sm" onClick={openAdd}>
            <Plus className="size-4" aria-hidden="true" />
            Add Contact
=======
        actions={
          <Button size="sm" onClick={() => setShowAddForm((prev) => !prev)}>
            <Plus className="size-3.5" aria-hidden="true" />
            {showAddForm ? 'Cancel' : 'Add contact'}
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
          </Button>
        }
      />

<<<<<<< HEAD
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
=======
      {showAddForm ? (
        <Panel className="mt-4 p-5">
          <h2 className="text-[14px] font-semibold text-ink">New khata contact</h2>
          <form onSubmit={handleCreateContact} className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="contact-name" className="block text-[11.5px] font-semibold text-ink/70">
                Name *
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Suresh Verma"
                className="mt-1 h-9 w-full rounded-container border border-rule bg-paper px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-phone" className="block text-[11.5px] font-semibold text-ink/70">
                WhatsApp number
              </label>
              <input
                id="contact-phone"
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="mt-1 h-9 w-full rounded-container border border-rule bg-paper px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="contact-aliases" className="block text-[11.5px] font-semibold text-ink/70">
                Aliases (comma-separated)
              </label>
              <input
                id="contact-aliases"
                type="text"
                value={newAliases}
                onChange={(e) => setNewAliases(e.target.value)}
                placeholder="Suresh bhai, Verma ji"
                className="mt-1 h-9 w-full rounded-container border border-rule bg-paper px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
              />
            </div>

            {createError ? (
              <div className="sm:col-span-3 rounded-container border border-scarlet/30 bg-scarlet-soft px-3 py-2 text-[12.5px] text-scarlet-deep">
                {createError}
              </div>
            ) : null}

            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" size="sm" isLoading={creating} disabled={creating}>
                Save contact
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      <div className="mt-4 flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, or alias…"
            aria-label="Search contacts"
            className="h-9 w-full rounded-full border border-rule bg-paper pl-9 pr-4 text-[13px] text-ink placeholder:text-ink/40 focus:border-ink focus:outline-none"
          />
        </div>
        {loading ? <span className="text-[12px] text-ink/45">Loading…</span> : null}
      </div>

      <Panel className="mt-3 overflow-hidden">
        <LedgerTable
          caption="Khata contacts"
          columns={COLUMNS}
          rows={rows}
          emptyLabel={error ? 'Could not load contacts' : 'No contacts yet'}
          emptyHint={
            error
              ? error
              : search.trim()
                ? `No contacts matched "${search.trim()}".`
                : 'Add your first customer or supplier using the button above.'
          }
          minHeight="min-h-[260px]"
        />
      </Panel>

      <p className="mt-3 text-[11.5px] text-ink/40">
        Total Lena and Total Dena on the dashboard are calculated from these contacts.
      </p>
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    </>
  );
};

export default ContactsPage;
