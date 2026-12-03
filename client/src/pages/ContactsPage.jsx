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

  return (
    <>
      <PageHeader
        title="Contacts"
        actions={
          <Button size="sm" onClick={() => setShowAddForm((prev) => !prev)}>
            <Plus className="size-3.5" aria-hidden="true" />
            {showAddForm ? 'Cancel' : 'Add contact'}
          </Button>
        }
      />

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
    </>
  );
};

export default ContactsPage;
