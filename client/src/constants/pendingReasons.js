/**
 * Why the AI did not post a command on its own. Each code maps to one fixed
 * sentence; nothing is generated per record.
 */
export const REASON_LABELS = {
  CONTACT_NOT_FOUND: 'Customer not found',
  MULTIPLE_CONTACTS: 'Multiple customers match',
  AMOUNT_UNCLEAR: 'Amount unclear',
  MISSING_INFORMATION: 'Information missing',
  AMBIGUOUS_TYPE: 'Transaction type unclear',
  LOW_CONFIDENCE: 'Low confidence',
  LARGE_AMOUNT: 'Large amount',
  WEAK_NAME_MATCH: 'Name matched weakly',
};

export const reasonLabel = (code) => REASON_LABELS[code] ?? code ?? 'Needs review';

export const PENDING_FILTERS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'COMPLETED', label: 'Confirmed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'all', label: 'All' },
];
