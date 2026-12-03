import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Undo2 } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { ContactFormModal } from '../components/contacts/ContactFormModal';
import { EntrySheet } from '../components/ledger/EntrySheet';
import { Amount } from '../components/ui/Amount';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorNotice } from '../components/ui/ErrorNotice';
import { Pagination } from '../components/ui/Pagination';
import { Panel } from '../components/ui/Panel';
import { SkeletonRows } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import {
  TRANSACTION_TYPES,
  TRANSACTION_FILTERS,
  balanceDirection,
  balanceTone,
  transactionType,
} from '../constants/ledger';
import { useContactLedger } from '../hooks/useContactLedger';
import { describeApiError } from '../lib/apiError';
import { archiveContact } from '../lib/contactsApi';
import { undoEntry } from '../lib/ledgerApi';
import { formatDateTime } from '../lib/date';
import { formatPaise } from '../lib/money';

const TOTAL_CELLS = [
  { key: 'creditPaise', label: 'Total credit', hint: 'Udhar given' },
  { key: 'paymentsReceivedPaise', label: 'Payments received', hint: 'Money in' },
  { key: 'debitPaise', label: 'Total debit', hint: 'Udhar taken' },
  { key: 'paymentsMadePaise', label: 'Payments made', hint: 'Money out' },
];

export const ContactLedgerPage = () => {
  const { id } = useParams();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [sheetType, setSheetType] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [undoTarget, setUndoTarget] = useState(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  const { contact, ledger, status, error, reload } = useContactLedger(id, {
    page,
    limit: 25,
    type: typeFilter,
  });

  const isLoading = status === 'loading';
  const entries = ledger?.entries ?? [];
  const totals = ledger?.totals;
  const reversedIds = new Set(ledger?.reversedIds ?? []);

  const runUndo = async () => {
    if (!undoTarget) return;
    setIsUndoing(true);
    try {
      await undoEntry(
        undoTarget.id,
        `Reversed: ${transactionType(undoTarget.type).label} of ${formatPaise(undoTarget.amountPaise)}`,
      );
      toast.success('Reversal recorded. The original entry stays in the history.');
      setUndoTarget(null);
      await reload();
    } catch (undoError) {
      toast.error(describeApiError(undoError));
    } finally {
      setIsUndoing(false);
    }
  };

  const runArchive = async () => {
    setIsArchiving(true);
    try {
      await archiveContact(id);
      toast.success('Customer archived. Entries and balance are kept.');
      setArchiveOpen(false);
      await reload();
    } catch (archiveError) {
      toast.error(describeApiError(archiveError));
    } finally {
      setIsArchiving(false);
    }
  };

  if (status === 'error' && !contact) {
    return (
      <>
        <PageHeader title="Customer ledger" />
        <ErrorNotice message={error ?? 'This customer could not be loaded.'} onRetry={reload} className="mt-5" />
        <Link to="/contacts" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] text-ink/55 hover:text-ink">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to contacts
        </Link>
      </>
    );
  }

  return (
    <>
      <Link
        to="/contacts"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink/50 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Contacts
      </Link>

      <div className="mt-2">
        <PageHeader
          title={contact?.name ?? 'Loading…'}
          actions={
            <>
              <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)} disabled={!contact}>
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit
              </Button>
              <Button
                size="sm"
                variant="quiet"
                onClick={() => setArchiveOpen(true)}
                disabled={!contact || !contact.isActive}
              >
                Archive
              </Button>
            </>
          }
        />
      </div>

      <div className="plaque mt-4">
        <div className="plaque-inner overflow-hidden">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink/40">Khata account</p>
              <p className="mt-1.5 text-[13px] tabular-nums text-ink/60">
                {contact?.phone || 'No phone saved'}
              </p>
              {contact?.notes ? (
                <p className="mt-1.5 max-w-sm text-[12px] leading-relaxed text-ink/45">{contact.notes}</p>
              ) : null}
              {contact && !contact.isActive ? (
                <p className="mt-2 inline-block bg-disc px-2 py-0.5 text-[11px] font-semibold text-ink/55">
                  Archived — kept for history
                </p>
              ) : null}
            </div>

            <div className="shrink-0 sm:text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink/40">
                Current balance
              </p>
              <p
                className="mt-1 font-display text-[34px] leading-none tracking-[-0.02em] tabular-nums text-ink"
                aria-live="polite"
              >
                {formatPaise(contact?.balancePaise) ?? '—'}
              </p>
              <p className={`mt-1.5 text-[12px] font-semibold ${balanceTone(contact?.balancePaise ?? 0)}`}>
                {contact ? balanceDirection(contact.balancePaise) : '—'}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 divide-rule border-t border-rule sm:grid-cols-4 sm:divide-x">
            {TOTAL_CELLS.map((cell) => (
              <div key={cell.key} className="border-b border-rule px-5 py-3 last:border-b-0 sm:border-b-0">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.05em] text-ink/40">
                  {cell.label}
                </dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-ink">
                  {isLoading ? (
                    <span className="skeleton-bar block h-4 w-20" />
                  ) : (
                    formatPaise(totals?.[cell.key] ?? 0) ?? '—'
                  )}
                </dd>
                <p className="mt-0.5 text-[10.5px] text-ink/35">{cell.hint}</p>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {TRANSACTION_TYPES.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant="secondary"
            onClick={() => setSheetType(option.value)}
            disabled={!contact || !contact.isActive}
          >
            {option.label}
          </Button>
        ))}
        {contact && !contact.isActive ? (
          <span className="text-[11.5px] text-ink/40">
            Archived customers cannot receive new transactions.
          </span>
        ) : null}
      </div>

      <Panel className="mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-3 sm:px-5">
          <h2 className="text-[13px] font-semibold text-ink">Transaction history</h2>
          <label className="flex items-center gap-2 text-[12px] text-ink/55">
            <span className="sr-only">Filter by type</span>
            <select
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value);
                setPage(1);
              }}
              className="h-8 rounded-container border border-rule bg-paper px-2 text-[12px] text-ink outline-hidden focus:border-ink"
            >
              {TRANSACTION_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error ? <ErrorNotice message={error} onRetry={reload} className="border-x-0 border-t-0" /> : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <caption className="sr-only">Transaction history for this customer</caption>
            <thead>
              <tr className="bg-paper-soft">
                <th scope="col" className="w-[168px] border-b border-rule px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  Date
                </th>
                <th scope="col" className="w-[150px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Type
                </th>
                <th scope="col" className="border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Note
                </th>
                <th scope="col" className="w-[130px] border-b border-rule px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Amount
                </th>
                <th scope="col" className="w-[92px] border-b border-rule px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <SkeletonRows rows={6} columns={5} columnWidths={['80%', '60%', '70%', '50%', '40%']} />
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-0">
                    <EmptyState
                      label={typeFilter ? 'No transactions of this type' : 'No transactions yet'}
                      hint={
                        typeFilter
                          ? 'Choose All types to see the whole history.'
                          : 'Record the first udhaar or payment for this customer.'
                      }
                      action={
                        typeFilter ? (
                          <Button size="sm" variant="secondary" onClick={() => setTypeFilter('')}>
                            Clear filter
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => setSheetType('ADD_CREDIT')}
                            disabled={!contact || !contact.isActive}
                          >
                            Record transaction
                          </Button>
                        )
                      }
                    />
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const isReversal = entry.type === 'REVERSAL';
                  const isAlreadyReversed = reversedIds.has(entry.id);

                  return (
                    <tr
                      key={entry.id}
                      className={`border-b border-rule last:border-0 ${
                        isReversal || isAlreadyReversed ? 'bg-paper-soft' : ''
                      }`}
                    >
                      <td className="px-4 py-3 text-[12px] tabular-nums text-ink/55 sm:px-5">
                        {formatDateTime(entry.date) ?? '—'}
                      </td>
                      <td className="px-3 py-3 text-[12.5px] text-ink/75">
                        {isReversal ? 'Reversal' : transactionType(entry.type).label}
                        {isAlreadyReversed ? (
                          <span className="mt-0.5 block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-ink/35">
                            Reversed
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[240px] px-3 py-3 text-[12.5px] text-ink/60">
                        <span className="line-clamp-2">{entry.note || '—'}</span>
                      </td>
                      <td className="px-3 py-3 text-right text-[13px] font-semibold">
                        <Amount paise={entry.amountPaise} direction={entry.direction} />
                      </td>
                      <td className="px-4 py-3 text-right sm:px-5">
                        {!isReversal && !isAlreadyReversed ? (
                          <button
                            type="button"
                            onClick={() => setUndoTarget(entry)}
                            aria-label={`Reverse the ${transactionType(entry.type).label.toLowerCase()} of ${formatPaise(entry.amountPaise)}`}
                            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-semibold text-ink/45 transition-colors hover:bg-disc hover:text-ink"
                          >
                            <Undo2 className="size-3.5" aria-hidden="true" />
                            Reverse
                          </button>
                        ) : (
                          <span className="text-[11px] text-ink/25">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {ledger && ledger.total > 0 ? (
          <Pagination
            page={ledger.page}
            limit={ledger.limit}
            total={ledger.total}
            hasMore={ledger.hasMore}
            onPage={setPage}
          />
        ) : null}
      </Panel>

      <EntrySheet
        open={Boolean(sheetType)}
        onClose={() => setSheetType(null)}
        contactId={id}
        initialType={sheetType ?? 'ADD_CREDIT'}
        onRecorded={reload}
      />

      <ContactFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        contact={contact}
        onSaved={reload}
      />

      <ConfirmDialog
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        onConfirm={runUndo}
        title="Reverse this transaction?"
        description="A reversal is a new entry with the opposite effect. Nothing is deleted."
        confirmLabel="Record reversal"
        isLoading={isUndoing}
        details={
          undoTarget ? (
            <ul className="flex flex-col gap-1">
              <li>
                {transactionType(undoTarget.type).label} ·{' '}
                <span className="font-semibold">{formatPaise(undoTarget.amountPaise)}</span>
              </li>
              <li className="text-ink/50">{formatDateTime(undoTarget.date)}</li>
              {undoTarget.note ? <li className="text-ink/50">{undoTarget.note}</li> : null}
            </ul>
          ) : null
        }
      />

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={runArchive}
        title="Archive this customer?"
        description="The customer is hidden from the active list. Every entry and the balance stay in the ledger."
        confirmLabel="Archive customer"
        tone="danger"
        isLoading={isArchiving}
      />
    </>
  );
};

export default ContactLedgerPage;
