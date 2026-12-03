'use strict';

const { z } = require('zod');

/**
 * Schemas shared by the pipeline.
 *
 *  - INTENTS / intent groups           (constants)
 *  - OLLAMA_FORMAT                     (JSON schema sent to Ollama `format`)
 *  - LlmOutputSchema                   (Zod validation of what Ollama returns)
 *  - normalizeLlmOutput()              (Zod-validated + cleaned extraction)
 *  - PipelineResultSchema              (shape returned to the backend)
 */

const INTENTS = [
  'ADD_CREDIT',        // customer took goods/money on udhaar → customer owes owner
  'PAYMENT_RECEIVED',  // customer paid back → reduces what they owe
  'ADD_DEBIT',         // owner took goods/money on credit from someone → owner owes them
  'PAYMENT_MADE',      // owner paid someone back → reduces what owner owes
  'QUERY_BALANCE',
  'LIST_DUES',
  'ADD_CONTACT',
  'UPDATE_CONTACT',
  'UNDO_LAST',
  'SEND_REMINDER',
  'UNKNOWN',
];

const MONEY_INTENTS = ['ADD_CREDIT', 'PAYMENT_RECEIVED', 'ADD_DEBIT', 'PAYMENT_MADE'];
const READ_ONLY_INTENTS = ['QUERY_BALANCE', 'LIST_DUES'];
const CONTACT_INTENTS = ['ADD_CONTACT', 'UPDATE_CONTACT'];

const DECISIONS = ['AUTO_EXECUTE', 'CONFIRM', 'CLARIFY', 'REJECT'];

/**
 * JSON schema for Ollama structured outputs (`format` field, Ollama ≥ 0.5).
 * Deliberately flat with no nullable types: grammar-constrained decoding is
 * most reliable with simple types. "Absent" is encoded as "" / 0 and mapped
 * back to null by normalizeLlmOutput().
 */
const OLLAMA_FORMAT = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: INTENTS },
    name: { type: 'string', description: 'Person name exactly as spoken, without ji/bhai. "" if none.' },
    amount: { type: 'number', description: 'Amount in rupees as a plain number. 0 if none.' },
    amount_text: { type: 'string', description: 'Exact words from the transcript that express the amount. "" if none.' },
    note: { type: 'string', description: 'Short item/reason, e.g. "cheeni 2 kilo". "" if none.' },
    phone: { type: 'string', description: 'Phone number digits for contact intents. "" if none.' },
    new_name: { type: 'string', description: 'New name for UPDATE_CONTACT. "" if none.' },
    confidence: { type: 'number', description: '0 to 1: how sure you are about intent, name and amount.' },
  },
  required: ['intent', 'name', 'amount', 'amount_text', 'note', 'phone', 'new_name', 'confidence'],
};

// Lenient on input (LLMs sometimes send "500" or null), strict on output.
const emptyToNull = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' || /^(null|none|n\/a|unknown)$/i.test(s) ? null : s;
};

const LlmOutputSchema = z.object({
  intent: z
    .string()
    .transform((s) => s.trim().toUpperCase().replace(/[\s-]+/g, '_'))
    .pipe(z.enum(INTENTS).catch('UNKNOWN')),
  name: z.any().transform(emptyToNull).optional().default(null),
  amount: z
    .any()
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.]/g, ''));
      return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
    })
    .optional()
    .default(null),
  amount_text: z.any().transform(emptyToNull).optional().default(null),
  note: z.any().transform(emptyToNull).optional().default(null),
  phone: z
    .any()
    .transform((v) => {
      const s = emptyToNull(v);
      if (!s) return null;
      const digits = s.replace(/\D/g, '');
      return digits.length >= 10 ? digits.slice(-10) : null; // Indian 10-digit mobile
    })
    .optional()
    .default(null),
  new_name: z.any().transform(emptyToNull).optional().default(null),
  confidence: z
    .any()
    .transform((v) => {
      const n = typeof v === 'number' ? v : parseFloat(v);
      if (!Number.isFinite(n)) return 0.5;
      return Math.min(1, Math.max(0, n > 1 ? n / 100 : n)); // accept 0-100 too
    })
    .optional()
    .default(0.5),
});

/**
 * Validate + clean raw LLM JSON.
 * @returns {{ ok: true, data: object } | { ok: false, error: string, data: object }}
 */
function normalizeLlmOutput(raw) {
  const parsed = LlmOutputSchema.safeParse(raw ?? {});
  if (parsed.success) return { ok: true, data: parsed.data };
  return {
    ok: false,
    error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    data: {
      intent: 'UNKNOWN', name: null, amount: null, amount_text: null,
      note: null, phone: null, new_name: null, confidence: 0,
    },
  };
}

/** Shape returned to the backend by processVoiceNote()/processText(). */
const PipelineResultSchema = z.object({
  ok: z.boolean(),
  decision: z.object({
    action: z.enum(DECISIONS),
    confidence: z.number().min(0).max(1),
    reasons: z.array(z.string()),
    missing: z.array(z.string()),
    requiresConfirmation: z.boolean(),
    replyText: z.string(),
  }),
  intent: z.enum(INTENTS),
  entities: z.object({
    name: z.string().nullable(),
    contactId: z.string().nullable(),
    contactName: z.string().nullable(),
    contactCandidates: z.array(z.object({ id: z.any(), name: z.string(), score: z.number() }).passthrough()),
    isNewContact: z.boolean(),
    amount: z.number().nullable(),
    amountSource: z.enum(['both', 'parser', 'llm', 'none']),
    amountOptions: z.array(z.number()),
    note: z.string().nullable(),
    phone: z.string().nullable(),
    newName: z.string().nullable(),
  }),
  transcript: z
    .object({
      text: z.string(),
      language: z.string().nullable(),
    })
    .passthrough(),
  debug: z.any().optional(),
  error: z.string().optional(),
});

module.exports = {
  z,
  INTENTS,
  MONEY_INTENTS,
  READ_ONLY_INTENTS,
  CONTACT_INTENTS,
  DECISIONS,
  OLLAMA_FORMAT,
  LlmOutputSchema,
  normalizeLlmOutput,
  PipelineResultSchema,
};
