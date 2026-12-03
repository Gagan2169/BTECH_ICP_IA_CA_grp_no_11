/**
 * Integrations the backend actually calls. `configured` means the code path is
 * wired, not that the service is reachable right now — readiness for the AI
 * pipeline is reported by GET /health/ai and shown on Voice Logs.
 */
export const INTEGRATIONS = [
  {
    key: 'whatsapp',
    label: 'WhatsApp bot',
    configured: true,
    note: 'Runs on this server; status is owner-only',
  },
  {
    key: 'ollama',
    label: 'Ollama + Qwen',
    configured: true,
    note: 'Called by the AI bridge for every message',
  },
  {
    key: 'whisper',
    label: 'Whisper (speech to text)',
    configured: true,
    note: 'Called for voice notes',
  },
];

/** Shown in Settings; the ledger never prints a value that is not stored. */
export const CURRENCY_LABEL = 'INR (₹)';
export const CURRENCY_SAMPLE = 1234567;
