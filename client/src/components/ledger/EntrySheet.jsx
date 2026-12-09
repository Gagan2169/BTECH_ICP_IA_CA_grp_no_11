import { useEffect, useState } from 'react';
import { AmountInput, Field, TextArea, TextInput } from '../ui/Field';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/ToastProvider';
import { TRANSACTION_TYPES, transactionType } from '../../constants/ledger';
import { useContacts } from '../../hooks/useContacts';
import { createEntry } from '../../lib/ledgerApi';
import { describeApiError } from '../../lib/apiError';
import { formatPaise, parseRupeesToPaise } from '../../lib/money';
import { balanceTone } from '../../constants/ledger';
import { fromDateTimeInputValue, toDateTimeInputValue } from '../../lib/date';

/**
 * The one place money is recorded by hand. It is a sequence, not four equal
 * cards: pick the customer (unless already known), pick what happened, enter the
 * amount, then review the exact fields before posting.
 */
export const EntrySheet = ({
  open,
  onClose,
  contactId = null,
  initialType = 'ADD_CREDIT',
  onRecorded,
}) => {
  const toast = useToast();
  const needsContact = !contactId;

  const [type, setType] = useState(initialType);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [when, setWhen] = useState(() => toDateTimeInputValue());
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const contacts = useContacts({ search });
  const candidates = (contacts.data?.contacts ?? []).filter((contact) => contact.id !== contactId);

  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setAmount('');
    setNote('');
    setWhen(toDateTimeInputValue());
    setSearch('');
    setPicked(null);
    setErrors({});
    setIsSaving(false);
  }, [open, initialType]);

  const selectedType = transactionType(type);
  const paise = parseRupeesToPaise(amount);

  const submit = async (event) => {
    event.preventDefault();

    const nextErrors = {};
    if (needsContact && !picked) nextErrors.contact = 'Choose the customer first.';
    if (!paise) nextErrors.amount = 'Enter an amount greater than ₹0.';

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSaving(true);

    try {
      const result = await createEntry(picked?.id ?? contactId, {
        type,
        amountPaise: paise,
        note: note.trim() || undefined,
        date: fromDateTimeInputValue(when),
      });

      const name = picked?.name;
      toast.success(
        name
          ? `${selectedType.label} of ${formatPaise(paise)} recorded for ${name}.`
          : `${selectedType.label} of ${formatPaise(paise)} recorded.`,
      );

      onRecorded?.(result);
      onClose();
    } catch (error) {
      toast.error(describeApiError(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record transaction"
      description="Amounts are stored in paise; nothing is posted until you save."
      footer={
        <>
          <Button variant="quiet" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button size="sm" onClick={submit} isLoading={isSaving} disabled={isSaving}>
            Record transaction
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        {needsContact ? (
          <div>
            <Field
              label="Customer"
              htmlFor="entry-contact-search"
              required
              error={errors.contact}
              hint={picked ? undefined : 'Search by name or phone.'}
            >
              <TextInput
                id="entry-contact-search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPicked(null);
                }}
                placeholder="Ramesh, 98765…"
                autoComplete="off"
                aria-describedby="entry-contact-results"
              />
            </Field>

            <div id="entry-contact-results" className="mt-1.5 max-h-[168px] overflow-y-auto">
              {contacts.status === 'loading' ? (
                <p className="px-1 py-2 text-[12px] text-ink/40">Reading customers…</p>
              ) : contacts.status === 'error' ? (
                <div className="px-1 py-2">
                  <p role="alert" className="text-[12px] text-scarlet-deep">
                    {contacts.error || 'Could not load customers.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => contacts.reload()}
                    className="mt-1 text-[12px] font-semibold text-ink underline underline-offset-2"
                  >
                    Try again
                  </button>
                </div>
              ) : candidates.length === 0 ? (
                <p className="px-1 py-2 text-[12px] text-ink/40">
                  {search ? 'No customer matches that search.' : 'No customers yet.'}
                </p>
              ) : (
                <ul className="divide-y divide-rule">
                  {candidates.slice(0, 20).map((contact) => {
                    const isPicked = picked?.id === contact.id;
                    return (
                      <li key={contact.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPicked(contact);
                            setErrors((current) => ({ ...current, contact: undefined }));
                          }}
                          aria-pressed={isPicked}
                          className={`flex w-full items-center justify-between gap-3 px-1 py-2 text-left transition-colors ${
                            isPicked ? 'bg-disc' : 'hover:bg-paper-soft'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium text-ink">
                              {contact.name}
                            </span>
                            <span className="block truncate text-[11.5px] text-ink/40">
                              {contact.phone || 'No phone saved'}
                            </span>
                          </span>
                          <span className={`shrink-0 text-[12px] tabular-nums ${balanceTone(contact.balancePaise)}`}>
                            {formatPaise(contact.balancePaise) ?? '—'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        ) : null}

        <fieldset>
          <legend className="mb-1.5 text-[11.5px] font-semibold text-ink/60">What happened</legend>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Transaction type">
            {TRANSACTION_TYPES.map((option) => {
              const isActive = type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setType(option.value)}
                  className={`rounded-container border px-3 py-2 text-left transition-colors ${
                    isActive
                      ? 'border-ink bg-disc'
                      : 'border-rule bg-paper hover:border-ink/35 hover:bg-paper-soft'
                  }`}
                >
                  <span className="block text-[12.5px] font-semibold text-ink">{option.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-ink/45">{option.note}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field label="Amount (₹)" htmlFor="entry-amount" required error={errors.amount}>
          <AmountInput
            id="entry-amount"
            value={amount}
            onChange={(next) => {
              setAmount(next);
              setErrors((current) => ({ ...current, amount: undefined }));
            }}
            invalid={Boolean(errors.amount)}
            placeholder="500"
            autoComplete="off"
          />
        </Field>

        <Field label="Note" htmlFor="entry-note" hint="What was sold, given or repaid.">
          <TextArea
            id="entry-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Atta 10kg"
            maxLength={500}
          />
        </Field>

        <Field label="Date and time" htmlFor="entry-when">
          <TextInput
            id="entry-when"
            type="datetime-local"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            className="tabular-nums"
          />
        </Field>

        <div className="rounded-container bg-paper-soft px-3 py-2.5 text-[12px] leading-relaxed text-ink/60">
          <span className="font-semibold text-ink">
            {picked?.name ?? 'This customer'} · {selectedType.label} ·{' '}
            {paise ? formatPaise(paise) : '₹—'}
          </span>
          <span className="mt-0.5 block">
            {selectedType.direction > 0
              ? 'Increases what this customer owes you.'
              : 'Decreases what this customer owes you.'}
          </span>
        </div>
      </form>
    </Modal>
  );
};

export default EntrySheet;
