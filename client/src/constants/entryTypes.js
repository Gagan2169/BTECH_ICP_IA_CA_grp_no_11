/**
 * The four ways money moves, in the words a shopkeeper uses. The backend type
 * names stay untouched; this is display only.
 */
export const ENTRY_TYPE_LABELS = {
  ADD_CREDIT: 'Udhar given',
  PAYMENT_RECEIVED: 'Payment received',
  ADD_DEBIT: 'Udhar taken',
  PAYMENT_MADE: 'Payment made',
  REVERSAL: 'Reversal',
};

export const entryTypeLabel = (type) => ENTRY_TYPE_LABELS[type] ?? type;
