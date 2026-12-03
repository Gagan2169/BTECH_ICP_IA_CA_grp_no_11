import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, RefreshCw, X } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { ContactSelect } from '../components/contacts/ContactSelect';
import { Amount } from '../components/ui/Amount';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorNotice } from '../components/ui/ErrorNotice';
import { Field, AmountInput, TextInput, SelectInput } from '../components/ui/Field';
import { FilterTabs } from '../components/ui/FilterTabs';
import { Panel } from '../components/ui/Panel';
import { useToast } from '../components/ui/ToastProvider';
import { PENDING_FILTERS, reasonLabel } from '../constants/pendingReasons';
import { TRANSACTION_TYPES, transactionType } from '../constants/ledger';
import { usePendingActions } from '../hooks/usePendingActions';
import { describeApiError } from '../lib/apiError';
import { confirmPendingAction, rejectPendingAction } from '../lib/pendingActionsApi';
import { formatDateTime } from '../lib/date';
import { formatPaise, parseRupeesToPaise } from '../lib/money';

const draftFrom = (action) => ({
  contactId: action?.proposed.contactId ?? '',
  type: action?.proposed.type ?? 'ADD_CREDIT',
  amount: action?.proposed.amountPaise ? String(action.proposed.amountPaise / 100) : '',
  note: action?.proposed.note ?? '',
});

/**
 * Queue of commands the AI would not post on its own, with the source message
 * beside the proposal. Nothing is posted until Confirm, and the server makes a
 * double confirm harmless.
 */
export const PendingActionsPage = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusId = searchParams.get('focus');

  const [filter, setFilter] = useState(focusId ? 'all' : 'PENDING');
  const [selectedId, setSelectedId] = useState(focusId);
  // Edits are kept per action id, so switching rows never loses or mixes them.
  const [edits, setEdits] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const { data, status, error, reload } = usePendingActions({ status: filter, limit: 50 });
  const actions = data?.actions ?? [];

  const selected = actions.find((action) => action.id === selectedId) ?? actions[0] ?? null;
  const baseline = selected ? draftFrom(selected) : null;
  const draft = selected ? edits[selected.id] ?? baseline : null;

  const setDraft = (updater) => {
    if (!selected) return;
    setEdits((current) => {
      const previous = current[selected.id] ?? baseline;
      return {
        ...current,
        [selected.id]: typeof updater === 'function' ? updater(previous) : updater,
      };
    });
  };

  const resetDraft = () => {
    if (!selected) return;
    setEdits((current) => {
      const next = { ...current };
      delete next[selected.id];
      return next;
    });
  };

  const isPending = selected?.status === 'PENDING';
  // A confirm that was interrupted is still editable and can be completed.
  const isUnfinished = selected?.status === 'COMPLETED' && !selected?.resolution?.entryId;
  const canEdit = isPending || isUnfinished;
  const isDirty =
    Boolean(draft && baseline) &&
    (draft.contactId !== baseline.contactId ||
      draft.type !== baseline.type ||
      draft.amount !== baseline.amount ||
      draft.note !== baseline.note);

  const amountPaise = draft ? parseRupeesToPaise(draft.amount) : null;

  const select = (action) => {
    setSelectedId(action.id);
    if (focusId) {
      searchParams.delete('focus');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const overrides = () => {
    if (!isDirty) return {};
    return {
      ...(draft.contactId ? { contactId: draft.contactId } : {}),
      type: draft.type,
      ...(amountPaise ? { amountPaise } : {}),
      note: draft.note.trim(),
    };
  };

  const runConfirm = async () => {
    if (!selected) return;
    setIsBusy(true);
    try {
      const result = await confirmPendingAction(selected.id, overrides());
      toast.success(
        result.duplicated
          ? 'This action was already confirmed. No second entry was created.'
          : `Transaction recorded for ${selected.proposed.contactName ?? 'the customer'}.`,
      );
      setConfirmOpen(false);
      await reload();
    } catch (confirmError) {
      toast.error(describeApiError(confirmError));
    } finally {
      setIsBusy(false);
    }
  };

  const runReject = async () => {
    if (!selected) return;
    setIsBusy(true);
    try {
      await rejectPendingAction(selected.id);
      toast.success('Action rejected. No transaction was recorded.');
      setRejectOpen(false);
      await reload();
    } catch (rejectError) {
      toast.error(describeApiError(rejectError));
    } finally {
      setIsBusy(false);
    }
  };

  const ready = Boolean(
    selected &&
      draft &&
      draft.contactId &&
      amountPaise &&
      TRANSACTION_TYPES.some((type) => type.value === draft.type),
  );

  return (
    <>
      <PageHeader
        title="Pending Actions"
        description="Commands the AI would not post on its own. Check the source message, then confirm, edit or reject."
        actions={
          <Button size="sm" variant="secondary" onClick={reload} isLoading={status === 'refreshing'}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <div className="mt-4">
        <FilterTabs
          options={PENDING_FILTERS}
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setSelectedId(null);
          }}
          counts={data?.counts}
          label="Resolution state"
        />
      </div>

      {error ? <ErrorNotice message={error} onRetry={reload} className="mt-4" /> : null}

      {status === 'loading' ? (
        <Panel className="mt-4 px-5 py-10">
          <span className="skeleton-bar block h-3 w-40" />
          <span className="skeleton-bar mt-3 block h-3 w-72" />
        </Panel>
      ) : actions.length === 0 ? (
        <Panel className="mt-4">
          <EmptyState
            label={filter === 'PENDING' ? 'Nothing waiting on you' : 'No actions in this state'}
            hint={
              filter === 'PENDING'
                ? 'When the AI cannot match a customer or read an amount, the command waits here instead of guessing.'
                : 'Choose another filter to see the queue.'
            }
            minHeight="min-h-[220px]"
          />
        </Panel>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Panel className="overflow-hidden self-start">
            <h2 className="border-b border-rule px-4 py-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/45">
              Queue · {actions.length}
            </h2>
            <ul className="max-h-[520px] divide-y divide-rule overflow-y-auto">
              {actions.map((action) => {
                const isSelected = selected?.id === action.id;
                return (
                  <li key={action.id}>
                    <button
                      type="button"
                      onClick={() => select(action)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        isSelected ? 'bg-disc' : 'hover:bg-paper-soft'
                      }`}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[12.5px] font-semibold text-ink">
                          {action.proposed.contactName || action.extracted.name || 'Unknown customer'}
                        </span>
                        <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-ink">
                          <Amount paise={action.proposed.amountPaise} />
                        </span>
                      </span>
                      <span className="mt-1 block truncate text-[11px] text-ink/45">
                        {reasonLabel(action.reasonCode)}
                      </span>
                      <span className="mt-1 block text-[10.5px] tabular-nums text-ink/35">
                        {formatDateTime(action.createdAt) ?? '—'} · {action.senderNumber || 'unknown sender'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>

          {selected ? (
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule px-5 py-3">
                <div className="min-w-0">
                  <h2 className="text-[13px] font-semibold text-ink">Review command</h2>
                  <p className="mt-0.5 text-[11.5px] text-ink/45">
                    {reasonLabel(selected.reasonCode)} · received{' '}
                    {formatDateTime(selected.createdAt) ?? '—'}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                    selected.status === 'COMPLETED'
                      ? 'text-credit'
                      : selected.status === 'REJECTED'
                        ? 'text-ink/40'
                        : 'text-debit'
                  }`}
                >
                  {selected.status === 'COMPLETED'
                    ? 'Confirmed'
                    : selected.status === 'REJECTED'
                      ? 'Rejected'
                      : 'Pending'}
                </span>
              </div>

              <div className="grid gap-5 px-5 py-4 lg:grid-cols-2">
                <section aria-labelledby="source-heading">
                  <h3
                    id="source-heading"
                    className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/40"
                  >
                    Source message
                  </h3>
                  <blockquote className="mt-2 rounded-container bg-paper-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-ink">
                    {selected.extracted.transcript ? `“${selected.extracted.transcript}”` : 'Transcript not stored'}
                  </blockquote>

                  <dl className="mt-3 text-[12px]">
                    <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                      <dt className="text-ink/45">Sender</dt>
                      <dd className="tabular-nums text-ink">{selected.senderNumber || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                      <dt className="text-ink/45">Extracted intent</dt>
                      <dd className="text-ink">{transactionType(selected.extracted.intent).label}</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                      <dt className="text-ink/45">Extracted name</dt>
                      <dd className="text-ink">{selected.extracted.name || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                      <dt className="text-ink/45">Extracted amount</dt>
                      <dd className="text-ink">
                        {selected.extracted.amountPaise ? (
                          <Amount paise={selected.extracted.amountPaise} />
                        ) : (
                          'Not extracted'
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3 py-1.5">
                      <dt className="text-ink/45">Confidence</dt>
                      <dd className="tabular-nums text-ink">
                        {selected.extracted.confidence != null
                          ? selected.extracted.confidence.toFixed(2)
                          : '—'}
                      </dd>
                    </div>
                  </dl>

                  {selected.voiceLogId ? (
                    <Link
                      to={`/voice-logs`}
                      className="mt-3 inline-block text-[11.5px] font-semibold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink"
                    >
                      Open the voice log
                    </Link>
                  ) : null}
                </section>

                <section aria-labelledby="proposal-heading">
                  <h3
                    id="proposal-heading"
                    className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/40"
                  >
                    Proposed transaction
                  </h3>

                  {canEdit ? (
                    <div className="mt-2 flex flex-col gap-3">
                      {isUnfinished ? (
                        <p className="text-[11.5px] leading-relaxed text-debit">
                          The earlier confirm was interrupted before the entry was written. Choose the
                          customer and amount, then finish posting.
                        </p>
                      ) : null}
                      <Field label="Customer" htmlFor="pending-contact" required>
                        <ContactSelect
                          id="pending-contact"
                          value={draft?.contactId ?? ''}
                          onChange={(contactId) => setDraft((current) => ({ ...current, contactId }))}
                          includeArchived
                        />
                      </Field>

                      {selected.candidates.length ? (
                        <div>
                          <p className="mb-1 text-[11.5px] font-semibold text-ink/55">
                            Names the AI considered
                          </p>
                          <ul className="flex flex-wrap gap-1.5">
                            {selected.candidates.map((candidate) => (
                              <li key={`${candidate.contactId}-${candidate.name}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft((current) => ({
                                      ...current,
                                      contactId: candidate.contactId ?? current.contactId,
                                    }))
                                  }
                                  className="rounded-full border border-ink/15 px-2.5 py-1 text-[11.5px] text-ink/65 transition-colors hover:border-ink/40 hover:text-ink"
                                >
                                  {candidate.name}
                                  {candidate.score != null ? ` · ${candidate.score.toFixed(2)}` : ''}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      <Field label="Transaction type" htmlFor="pending-type" required>
                        <SelectInput
                          id="pending-type"
                          value={draft?.type ?? 'ADD_CREDIT'}
                          onChange={(event) =>
                            setDraft((current) => ({ ...current, type: event.target.value }))
                          }
                        >
                          {TRANSACTION_TYPES.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </SelectInput>
                      </Field>

                      <Field
                        label="Amount (₹)"
                        htmlFor="pending-amount"
                        required
                        hint={
                          draft?.amount && !amountPaise ? 'Enter a rupee amount greater than ₹0.' : undefined
                        }
                      >
                        <AmountInput
                          id="pending-amount"
                          value={draft?.amount ?? ''}
                          onChange={(amount) => setDraft((current) => ({ ...current, amount }))}
                          invalid={Boolean(draft?.amount) && !amountPaise}
                        />
                      </Field>

                      <Field label="Note" htmlFor="pending-note">
                        <TextInput
                          id="pending-note"
                          value={draft?.note ?? ''}
                          onChange={(event) =>
                            setDraft((current) => ({ ...current, note: event.target.value }))
                          }
                          placeholder="What was sold or repaid"
                          maxLength={500}
                        />
                      </Field>

                      <div className="rounded-container bg-paper-soft px-3 py-2.5 text-[12px] leading-relaxed text-ink/60">
                        <span className="font-semibold text-ink">
                          {selected.proposed.contactName || 'Choose a customer'} ·{' '}
                          {transactionType(draft?.type).label} ·{' '}
                          {amountPaise ? formatPaise(amountPaise) : '₹—'}
                        </span>
                        <span className="mt-0.5 block">
                          {isDirty ? 'Unsaved changes — they post when you confirm.' : 'Matches the proposal.'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={!ready || isBusy}>
                          <Check className="size-3.5" aria-hidden="true" />
                          {isUnfinished ? 'Finish posting' : 'Confirm'}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setRejectOpen(true)}
                          disabled={isBusy}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Reject
                        </Button>
                        {isDirty ? (
                          <Button size="sm" variant="quiet" onClick={resetDraft} disabled={isBusy}>
                            Reset changes
                          </Button>
                        ) : null}
                      </div>
                      {!ready ? (
                        <p className="text-[11.5px] text-ink/45">
                          Choose a customer and enter an amount to enable Confirm.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-col gap-3">
                      <dl className="text-[12.5px]">
                        <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                          <dt className="text-ink/45">Customer</dt>
                          <dd className="text-ink">{selected.proposed.contactName || '—'}</dd>
                        </div>
                        <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                          <dt className="text-ink/45">Type</dt>
                          <dd className="text-ink">{transactionType(selected.proposed.type).label}</dd>
                        </div>
                        <div className="flex justify-between gap-3 border-b border-rule py-1.5">
                          <dt className="text-ink/45">Amount</dt>
                          <dd className="text-ink">
                            <Amount paise={selected.proposed.amountPaise} />
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3 py-1.5">
                          <dt className="text-ink/45">Resolved</dt>
                          <dd className="text-ink">{formatDateTime(selected.resolution.at) ?? '—'}</dd>
                        </div>
                      </dl>

                      {selected.resolution.entryId ? (
                        <Link
                          to={
                            selected.proposed.contactId
                              ? `/contacts/${selected.proposed.contactId}`
                              : '/ledger'
                          }
                          className="inline-flex w-fit items-center gap-1.5 rounded-full border border-ink/20 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
                        >
                          {selected.proposed.contactId ? 'Open customer ledger' : 'Open the ledger'}
                        </Link>
                      ) : (
                        <p className="text-[11.5px] leading-relaxed text-ink/45">
                          No ledger entry was created for this command.
                        </p>
                      )}

                      {selected.status === 'COMPLETED' ? (
                        <p className="text-[11.5px] leading-relaxed text-ink/45">
                          {selected.whatsappNotice.sent
                            ? 'A WhatsApp confirmation was sent.'
                            : selected.whatsappNotice.error
                              ? `WhatsApp confirmation not sent: ${selected.whatsappNotice.error}`
                              : 'No WhatsApp confirmation was sent.'}
                        </p>
                      ) : null}
                    </div>
                  )}
                </section>
              </div>
            </Panel>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={runConfirm}
        title="Post this transaction?"
        description="This writes to the khata. Undo later by reversing the entry."
        confirmLabel="Post transaction"
        isLoading={isBusy}
        details={
          <ul className="flex flex-col gap-1">
            <li>
              {selected?.proposed.contactName ?? 'Customer'} · {transactionType(draft?.type).label}
            </li>
            <li className="font-semibold">
              {amountPaise ? formatPaise(amountPaise) : 'No amount entered'}
            </li>
            {draft?.note ? <li className="text-ink/50">{draft.note}</li> : null}
            {isDirty ? <li className="text-ink/50">Edited from the AI proposal.</li> : null}
          </ul>
        }
      />

      <ConfirmDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        onConfirm={runReject}
        title="Reject this command?"
        description="The proposal is closed and no ledger entry is created."
        confirmLabel="Reject command"
        tone="danger"
        isLoading={isBusy}
      />
    </>
  );
};

export default PendingActionsPage;
