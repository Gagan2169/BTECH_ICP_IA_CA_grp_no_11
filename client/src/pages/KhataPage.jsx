import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { LedgerTable } from '../components/ui/LedgerTable';
import { Panel } from '../components/ui/Panel';
import { contactsApi, ledgerApi } from '../lib/api';
import { describeApiError } from '../lib/apiError';
import { formatINROrUnavailable } from '../lib/currency';
import { formatDateTime } from '../lib/date';
import { ENTRY_FORM_TYPES, ENTRY_TYPE_META, paiseToRupees } from '../lib/ledgerFormat';

const COLUMNS = [
  { key: 'date', label: 'Date', className: 'w-[160px]' },
  { key: 'type', label: 'Type', className: 'w-[150px]' },
  { key: 'note', label: 'Note' },
  { key: 'amount', label: 'Amount', align: 'right', className: 'w-[140px]' },
  { key: 'actions', label: '', align: 'right', className: 'w-[90px]' },
];

export const KhataPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [contact, setContact] = useState(null);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [type, setType] = useState('ADD_CREDIT');
  const [amountRupees, setAmountRupees] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [undoingId, setUndoingId] = useState(null);

  const loadKhata = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [contactData, entriesData] = await Promise.all([
        contactsApi.get(id),
        ledgerApi.listEntries(id, { limit: 100 }),
      ]);
      setContact(contactData?.contact ?? contactData);
      const list = Array.isArray(entriesData) ? entriesData : entriesData?.entries ?? [];
      setEntries(list);
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadKhata();
  }, [loadKhata]);

  const handleAddEntry = async (e) => {
    e.preventDefault();
    setFormError(null);

    const parsedRupees = Number(amountRupees);
    const amountPaise = Math.round(parsedRupees * 100);
    if (!Number.isFinite(parsedRupees) || amountPaise <= 0) {
      setFormError('Enter a valid positive amount in rupees.');
      return;
    }

    setSubmitting(true);
    try {
      await ledgerApi.addEntry(id, {
        type,
        amountPaise,
        note: note.trim() || undefined,
        source: 'DASHBOARD',
      });
      setAmountRupees('');
      setNote('');
      await loadKhata();
    } catch (err) {
      setFormError(describeApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUndo = async (entryId) => {
    setUndoingId(entryId);
    setFormError(null);
    try {
      await ledgerApi.undoEntry(entryId);
      await loadKhata();
    } catch (err) {
      setFormError(describeApiError(err));
    } finally {
      setUndoingId(null);
    }
  };

  const handleDeactivate = async () => {
    try {
      await contactsApi.remove(id);
      navigate('/contacts');
    } catch (err) {
      setFormError(describeApiError(err));
    }
  };

  const reversedIds = new Set(
    entries.map((entry) => entry.reversesEntryId).filter(Boolean),
  );

  const balancePaise = Number(contact?.balancePaise ?? 0);
  const balanceText =
    balancePaise > 0
      ? `${formatINROrUnavailable(paiseToRupees(balancePaise))} (Lena)`
      : balancePaise < 0
        ? `${formatINROrUnavailable(paiseToRupees(Math.abs(balancePaise)))} (Dena)`
        : '₹0 (Settled)';

  const balanceColor =
    balancePaise > 0
      ? 'text-[#15803D]'
      : balancePaise < 0
        ? 'text-[#B91C1C]'
        : 'text-ink/70';

  const rows = entries.map((entry) => {
    const entryId = entry.id ?? entry._id;
    const meta = ENTRY_TYPE_META[entry.type] ?? {
      label: entry.type,
      tone: 'text-ink bg-ink/[0.06]',
    };
    const isPositive = entry.direction > 0;
    const canUndo = entry.type !== 'REVERSAL' && !reversedIds.has(entryId);

    return (
      <tr key={entryId} className="border-b border-rule last:border-b-0 hover:bg-paper-soft/60">
        <td className="px-5 py-3 text-[12.5px] tabular-nums text-ink/60">
          {entry.date ? formatDateTime(new Date(entry.date)) : '—'}
        </td>
        <td className="px-5 py-3">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.tone}`}>
            {meta.label}
          </span>
        </td>
        <td className="px-5 py-3 text-[13px] text-ink/75">
          {entry.note || <span className="text-ink/35">—</span>}
        </td>
        <td
          className={`px-5 py-3 text-right text-[13.5px] font-semibold tabular-nums ${
            isPositive ? 'text-[#15803D]' : 'text-[#B91C1C]'
          }`}
        >
          {isPositive ? '+' : '-'}
          {formatINROrUnavailable(paiseToRupees(entry.amountPaise))}
        </td>
        <td className="px-5 py-3 text-right">
          {canUndo ? (
            <button
              type="button"
              onClick={() => handleUndo(entryId)}
              disabled={undoingId === entryId}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-ink/65 hover:bg-ink/[0.06] hover:text-ink disabled:opacity-50"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              {undoingId === entryId ? 'Undoing…' : 'Undo'}
            </button>
          ) : (
            <span className="text-[11px] text-ink/35">
              {entry.type === 'REVERSAL' ? 'Reversal' : 'Reversed'}
            </span>
          )}
        </td>
      </tr>
    );
  });

  return (
    <>
      <div className="mb-3">
        <Link
          to="/contacts"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink/60 hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to contacts
        </Link>
      </div>

      <PageHeader
        title={contact?.name ?? (loading ? 'Loading khata…' : 'Khata')}
        description={contact?.phone ? `WhatsApp: ${contact.phone}` : undefined}
        actions={
          contact?.isActive !== false && contact ? (
            <Button variant="ghost" size="sm" onClick={handleDeactivate}>
              Deactivate contact
            </Button>
          ) : null
        }
      />

      {error ? (
        <Panel className="mt-4 border-scarlet/30 bg-scarlet-soft p-5 text-[13px] text-scarlet-deep">
          {error}
        </Panel>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Panel className="p-5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/45">
              Net balance
            </span>
            <p className={`mt-2 text-[24px] font-semibold tabular-nums ${balanceColor}`}>
              {loading && !contact ? '…' : balanceText}
            </p>
          </Panel>

          <Panel className="p-5">
            <h2 className="text-[14px] font-semibold text-ink">Record entry</h2>
            <form onSubmit={handleAddEntry} className="mt-3 space-y-3">
              <div>
                <label htmlFor="entry-type" className="block text-[11.5px] font-semibold text-ink/70">
                  Transaction type
                </label>
                <select
                  id="entry-type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="mt-1 h-9 w-full rounded-container border border-rule bg-paper px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
                >
                  {ENTRY_FORM_TYPES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="entry-amount" className="block text-[11.5px] font-semibold text-ink/70">
                  Amount (₹)
                </label>
                <input
                  id="entry-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  placeholder="250"
                  className="mt-1 h-9 w-full rounded-container border border-rule bg-paper px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="entry-note" className="block text-[11.5px] font-semibold text-ink/70">
                  Note (optional)
                </label>
                <input
                  id="entry-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="2 bags rice"
                  className="mt-1 h-9 w-full rounded-container border border-rule bg-paper px-3 text-[13px] text-ink focus:border-ink focus:outline-none"
                />
              </div>

              {formError ? (
                <div className="rounded-container border border-scarlet/30 bg-scarlet-soft px-3 py-2 text-[12px] text-scarlet-deep">
                  {formError}
                </div>
              ) : null}

              <Button type="submit" className="w-full" size="sm" isLoading={submitting} disabled={submitting}>
                Post entry
              </Button>
            </form>
          </Panel>
        </div>

        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-rule px-5 py-3">
            <h2 className="text-[14px] font-semibold text-ink">Ledger history</h2>
            <span className="text-[11.5px] text-ink/45">
              {loading ? 'Loading…' : `${entries.length} entries`}
            </span>
          </div>
          <LedgerTable
            caption="Contact khata entries"
            columns={COLUMNS}
            rows={rows}
            emptyLabel="No entries yet"
            emptyHint="Use the form on the left to record the first credit or payment for this contact."
            minHeight="min-h-[260px]"
          />
        </Panel>
      </div>
    </>
  );
};

export default KhataPage;
