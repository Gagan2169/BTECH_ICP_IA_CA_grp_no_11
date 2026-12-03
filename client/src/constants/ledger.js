/**
 * The four ways money moves, in the shopkeeper's words. The backend type names
 * are never changed; this is presentation only.
 *
 * direction follows the API: +1 raises the balance (the customer owes more),
 * -1 lowers it.
 */
export const TRANSACTION_TYPES = [
  {
    value: 'ADD_CREDIT',
    label: 'Udhar Given',
    shortLabel: 'Udhar given',
    direction: 1,
    note: 'Goods or money given on credit',
  },
  {
    value: 'PAYMENT_RECEIVED',
    label: 'Payment Received',
    shortLabel: 'Payment in',
    direction: -1,
    note: 'Customer paid you',
  },
  {
    value: 'ADD_DEBIT',
    label: 'Udhar Taken',
    shortLabel: 'Udhar taken',
    direction: -1,
    note: 'You took credit from this customer',
  },
  {
    value: 'PAYMENT_MADE',
    label: 'Payment Made',
    shortLabel: 'Payment out',
    direction: 1,
    note: 'You paid this customer',
  },
];

const BY_VALUE = new Map(TRANSACTION_TYPES.map((type) => [type.value, type]));

export const transactionType = (value) =>
  BY_VALUE.get(value) ?? { value, label: 'Reversal', shortLabel: 'Reversal', direction: 0 };

export const typeLabel = (value) => transactionType(value).label;

/** "Customers owe you" / "You owe" / "Settled" — stated, not implied by colour. */
export const balanceDirection = (balancePaise) => {
  if (!balancePaise) return 'Settled';
  return balancePaise > 0 ? 'Owes you' : 'You owe';
};

export const balanceTone = (balancePaise) => {
  if (!balancePaise) return 'text-ink/45';
  return balancePaise > 0 ? 'text-credit' : 'text-debit';
};

export const TRANSACTION_FILTERS = [
  { value: '', label: 'All types' },
  ...TRANSACTION_TYPES.map((type) => ({ value: type.value, label: type.label })),
  { value: 'REVERSAL', label: 'Reversal' },
];
