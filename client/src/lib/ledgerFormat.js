export const ENTRY_TYPE_META = {
  ADD_CREDIT: {
    label: 'Credit given',
    shortLabel: 'Lena +',
    tone: 'text-[#15803D] bg-[#15803D]/10',
  },
  PAYMENT_RECEIVED: {
    label: 'Payment received',
    shortLabel: 'Received',
    tone: 'text-ink bg-ink/[0.06]',
  },
  ADD_DEBIT: {
    label: 'Debit added',
    shortLabel: 'Dena +',
    tone: 'text-[#B91C1C] bg-[#B91C1C]/10',
  },
  PAYMENT_MADE: {
    label: 'Payment made',
    shortLabel: 'Paid',
    tone: 'text-ink bg-ink/[0.06]',
  },
  REVERSAL: {
    label: 'Reversal',
    shortLabel: 'Undo',
    tone: 'text-[#D97706] bg-[#D97706]/10',
  },
};

export const ENTRY_FORM_TYPES = [
  { value: 'ADD_CREDIT', label: 'Credit given (Customer owes you)' },
  { value: 'PAYMENT_RECEIVED', label: 'Payment received (Customer paid)' },
  { value: 'ADD_DEBIT', label: 'Debit added (You owe customer)' },
  { value: 'PAYMENT_MADE', label: 'Payment made (You paid customer)' },
];

export const paiseToRupees = (paise) => {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) return null;
  return Number(paise) / 100;
};
