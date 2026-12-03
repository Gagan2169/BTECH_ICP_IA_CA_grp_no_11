/**
 * Integrations this scaffold deliberately does not implement.
 * Update `configured` only when the server actually starts using them.
 */
export const INTEGRATIONS = [
  {
    key: 'whatsapp',
    label: 'WhatsApp bot',
    configured: false,
    note: 'No webhook receiver yet',
  },
  {
    key: 'ollama',
    label: 'Ollama',
    configured: false,
    note: 'Model server not called yet',
  },
  {
    key: 'whisper',
    label: 'Whisper',
    configured: false,
    note: 'Transcription not built yet',
  },
];

/** Shown in Settings; the ledger never prints a value that is not stored. */
export const CURRENCY_LABEL = 'INR (₹)';
export const CURRENCY_SAMPLE = 1234567;
