/** Fixed labels for the statuses the backend stores. */
export const VOICE_STATUS = {
  RECEIVED: { label: 'Received', tone: 'text-ink/55' },
  TRANSCRIBING: { label: 'Transcribing', tone: 'text-ink/55' },
  TRANSCRIBED: { label: 'Transcribed', tone: 'text-ink/55' },
  PROCESSING: { label: 'Processing', tone: 'text-ink/55' },
  COMPLETED: { label: 'Completed', tone: 'text-credit' },
  FAILED: { label: 'Failed', tone: 'text-scarlet-deep' },
  NEEDS_CONFIRMATION: { label: 'Needs confirmation', tone: 'text-debit' },
};

export const voiceStatus = (value) => VOICE_STATUS[value] ?? { label: value ?? 'Unknown', tone: 'text-ink/45' };

export const VOICE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'successful', label: 'Successful' },
  { value: 'failed', label: 'Failed' },
  { value: 'pending', label: 'Pending' },
];

export const INTENT_LABELS = {
  ADD_CREDIT: 'Udhar given',
  PAYMENT_RECEIVED: 'Payment received',
  ADD_DEBIT: 'Udhar taken',
  PAYMENT_MADE: 'Payment made',
  QUERY_BALANCE: 'Balance query',
  LIST_DUES: 'List dues',
  ADD_CONTACT: 'New contact',
  UPDATE_CONTACT: 'Contact update',
  UNDO_LAST: 'Undo last entry',
  SEND_REMINDER: 'Send reminder',
  UNKNOWN: 'Unknown',
};

export const intentLabel = (value) => INTENT_LABELS[value] ?? value ?? '—';
