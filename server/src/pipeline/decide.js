'use strict';

const { MONEY_INTENTS, READ_ONLY_INTENTS } = require('./schema');
const { parseHindiNumber } = require('./hindiNumbers');

/**
 * Confidence-based decision logic.
 *
 * Combines four independent signals:
 *   1. STT quality         (Whisper avg log-prob, no-speech prob, duration)
 *   2. LLM self-confidence (0..1 from the extraction)
 *   3. Amount agreement    (deterministic Hindi parser vs LLM amount)
 *   4. Name match quality  (fuzzy match against the owner's contacts)
 *
 * and returns one of:
 *   AUTO_EXECUTE  – safe to write to the khata directly
 *   CONFIRM       – ask "haan/nahi" before writing (backend stores a PendingAction)
 *   CLARIFY       – something essential is missing/ambiguous; ask a question
 *   REJECT        – nothing usable (silence, noise, empty)
 *
 * Pure function: no I/O, no DB. Thresholds are overridable per call or via env.
 */

const DEFAULTS = {
  autoThreshold: num(process.env.DECIDE_AUTO_THRESHOLD, 0.85),
  confirmThreshold: num(process.env.DECIDE_CONFIRM_THRESHOLD, 0.5),
  largeAmount: num(process.env.DECIDE_LARGE_AMOUNT, 50000),   // always confirm above this
  maxNoSpeechProb: 0.6,
  minDurationSec: 0.6,
  alwaysConfirm: ['UNDO_LAST', 'UPDATE_CONTACT', 'SEND_REMINDER'],
};

function num(v, d) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : d;
}

const round3 = (x) => Math.round(x * 1000) / 1000;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

function formatINR(n) {
  if (n === null || n === undefined) return '';
  return '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

// ---------------------------------------------------------------------------
// Signal factors
// ---------------------------------------------------------------------------

/** Whisper avg_logprob ≈ -0.2 (clean) … -1.0 (poor). Map to 0.5..1. */
function sttFactor(stt = {}) {
  if (typeof stt.avgLogprob !== 'number') return 1;
  return clamp(1 + (stt.avgLogprob + 0.35) * 0.6, 0.5, 1);
}

/**
 * Reconcile parser amount with LLM amount.
 * @returns {{ amount, source, options, factor, reasons }}
 */
function reconcileAmount(llm, parsed) {
  const reasons = [];
  const llmAmount = llm.amount ?? null;
  const spanAmount = llm.amount_text ? parseHindiNumber(llm.amount_text) : null;
  const candidates = parsed?.candidates || [];
  const candidateValues = [...new Set(candidates.map((c) => c.value))];

  // Deterministic value from the transcript
  let det = null;
  if (parsed?.amount != null && !parsed.ambiguous) {
    det = parsed.amount;
  } else if (parsed?.ambiguous) {
    // multiple amounts in transcript: let the LLM's quoted span pick one, deterministically re-parsed
    if (spanAmount != null && candidateValues.includes(spanAmount)) det = spanAmount;
    else if (llmAmount != null && candidateValues.includes(llmAmount)) det = llmAmount;
    else reasons.push('MULTIPLE_AMOUNTS');
  }

  if (det != null && llmAmount != null) {
    if (Math.abs(det - llmAmount) < 0.01) {
      return { amount: det, source: 'both', options: [det], factor: 1, reasons };
    }
    reasons.push('AMOUNT_MISMATCH');
    // Deterministic parser wins, but we must confirm with both options shown.
    return { amount: det, source: 'parser', options: [det, llmAmount], factor: 0.6, reasons };
  }
  if (det != null) {
    reasons.push('AMOUNT_FROM_PARSER_ONLY');
    return { amount: det, source: 'parser', options: [det], factor: 0.85, reasons };
  }
  if (llmAmount != null) {
    reasons.push('AMOUNT_FROM_LLM_ONLY');
    const opts = candidateValues.length ? [llmAmount, ...candidateValues.filter((v) => v !== llmAmount)] : [llmAmount];
    return { amount: llmAmount, source: 'llm', options: opts, factor: 0.6, reasons };
  }
  if (candidateValues.length) {
    return { amount: null, source: 'none', options: candidateValues, factor: 0.5, reasons };
  }
  return { amount: null, source: 'none', options: [], factor: 1, reasons };
}

const NAME_FACTOR = { exact: 1, strong: 0.97, weak: 0.75, none: 0.7, ambiguous: 0.5, empty: 0.5 };

const CUSTOMER_SIDE = ['ADD_CREDIT', 'PAYMENT_RECEIVED'];
const SUPPLIER_SIDE = ['ADD_DEBIT', 'PAYMENT_MADE'];

// ---------------------------------------------------------------------------
// Reply text (Hinglish) — the bot can send this as-is
// ---------------------------------------------------------------------------

function describeAction(intent, name, amount, note) {
  const n = name || 'contact';
  const a = formatINR(amount);
  const nt = note ? ` (${note})` : '';
  switch (intent) {
    case 'ADD_CREDIT': return `${n} ke khate mein ${a} udhaar${nt}`;
    case 'PAYMENT_RECEIVED': return `${n} se ${a} mile${nt}`;
    case 'ADD_DEBIT': return `${n} se ${a} ka udhaar liya${nt}`;
    case 'PAYMENT_MADE': return `${n} ko ${a} diye${nt}`;
    case 'QUERY_BALANCE': return name ? `${n} ka balance` : 'kul balance';
    case 'LIST_DUES': return 'baaki logon ki list';
    case 'ADD_CONTACT': return `naya contact: ${n}`;
    case 'UPDATE_CONTACT': return `${n} ka contact update`;
    case 'UNDO_LAST': return 'pichhli entry cancel';
    case 'SEND_REMINDER': return `${n} ko payment reminder bhejna`;
    default: return '';
  }
}

function buildReply(action, intent, ent, missing, nameRes) {
  const desc = describeAction(intent, ent.contactName || ent.name, ent.amount, ent.note);
  if (action === 'REJECT') return 'Maaf kijiye, awaaz saaf nahi aayi. Kripya dobara voice note bhejein.';
  if (action === 'AUTO_EXECUTE') return `✅ ${desc}`;
  if (action === 'CONFIRM') {
    if (ent.amountOptions.length > 1) {
      return `${desc}? Amount confirm karein: ${ent.amountOptions.map(formatINR).join(' ya ')}`;
    }
    if (ent.isNewContact) return `"${ent.name}" naam ka contact nahi mila. Naya contact banakar ${desc} likh doon? (haan/nahi)`;
    return `${desc} — sahi hai? (haan/nahi)`;
  }
  // CLARIFY
  if (intent === 'UNKNOWN') return 'Samajh nahi aaya. Aise boliye: "Ramesh ko 500 udhaar diye" ya "Suresh ne 200 jama kiye".';
  if (nameRes?.status === 'ambiguous' && nameRes.candidates.length) {
    return `Kaunse ${ent.name}? ${nameRes.candidates.map((c, i) => `${i + 1}. ${c.name}`).join('  ')}`;
  }
  if (missing.includes('amount') && ent.amountOptions.length > 1) {
    return `Kitne rupaye? ${ent.amountOptions.map(formatINR).join(' ya ')}`;
  }
  if (missing.includes('name') && missing.includes('amount')) return 'Kiska aur kitne rupaye ka? Naam aur amount dono boliye.';
  if (missing.includes('name')) return `${formatINR(ent.amount)} kiske khate mein likhna hai?`;
  if (missing.includes('amount')) return `${ent.name || 'Is entry'} ke liye kitne rupaye?`;
  if (missing.includes('phone')) return `${ent.name} ka mobile number kya hai?`;
  return 'Thoda aur detail mein batayiye.';
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/**
 * @param {object} input
 * @param {{ text:string, language?:string, avgLogprob?:number, noSpeechProb?:number, durationSec?:number }} input.stt
 * @param {object} input.llm        normalized LLM output (schema.normalizeLlmOutput().data)
 * @param {object} input.parsed     hindiNumbers.extractAmounts(transcript)
 * @param {object} input.nameResult nameMatch.matchName(llm.name, contacts)
 * @param {object} [input.options]  threshold overrides
 */
function decide({ stt = {}, llm, parsed, nameResult, options = {} }) {
  const cfg = { ...DEFAULTS, ...options };
  const reasons = [];
  const missing = [];
  const intent = llm?.intent || 'UNKNOWN';
  const text = (stt.text || '').trim();

  const amountRes = reconcileAmount(llm || {}, parsed || {});
  reasons.push(...amountRes.reasons);

  const nameStatus = nameResult?.status || 'empty';
  const match = nameResult?.match || null;

  const entities = {
    name: llm?.name ?? null,
    contactId: match ? String(match.id) : null,
    contactName: match ? match.name : null,
    contactCandidates: nameResult?.candidates || [],
    isNewContact: false,
    amount: amountRes.amount,
    amountSource: amountRes.source,
    amountOptions: amountRes.options,
    note: llm?.note ?? null,
    phone: llm?.phone ?? null,
    newName: llm?.new_name ?? null,
  };

  const finish = (action, confidence) => {
    const c = round3(clamp(confidence));
    return {
      action,
      confidence: c,
      reasons: [...new Set(reasons)],
      missing,
      requiresConfirmation: action === 'CONFIRM',
      replyText: buildReply(action, intent, entities, missing, nameResult),
      entities,
    };
  };

  // ---- 1. Hard rejects --------------------------------------------------
  if (!text) { reasons.push('EMPTY_TRANSCRIPT'); return finish('REJECT', 0); }
  if (typeof stt.noSpeechProb === 'number' && stt.noSpeechProb > cfg.maxNoSpeechProb) {
    reasons.push('NO_SPEECH'); return finish('REJECT', 0);
  }
  if (typeof stt.durationSec === 'number' && stt.durationSec < cfg.minDurationSec) {
    reasons.push('TOO_SHORT'); return finish('REJECT', 0);
  }

  let conf = (llm?.confidence ?? 0.5) * sttFactor(stt);
  if (sttFactor(stt) < 0.8) reasons.push('LOW_STT_QUALITY');

  // ---- 2. Unknown intent -------------------------------------------------
  if (intent === 'UNKNOWN') { reasons.push('UNKNOWN_INTENT'); return finish('CLARIFY', conf); }

  // ---- 3. Money intents --------------------------------------------------
  if (MONEY_INTENTS.includes(intent)) {
    if (!entities.name) missing.push('name');
    if (entities.amount == null) missing.push('amount');
    if (nameStatus === 'ambiguous') { reasons.push('NAME_AMBIGUOUS'); missing.push('contact'); }
    if (missing.length) return finish('CLARIFY', conf * 0.5);

    conf *= amountRes.factor;
    conf *= NAME_FACTOR[nameStatus] ?? 0.7;

    let forceConfirm = false;
    if (nameStatus === 'none') { entities.isNewContact = true; reasons.push('NEW_CONTACT'); forceConfirm = true; }
    if (nameStatus === 'weak') { reasons.push('NAME_WEAK_MATCH'); forceConfirm = true; }
    if (amountRes.reasons.includes('AMOUNT_MISMATCH') || amountRes.source === 'llm') forceConfirm = true;
    if (entities.amount >= cfg.largeAmount) { reasons.push('LARGE_AMOUNT'); forceConfirm = true; }

    // contact type sanity check (customer vs supplier)
    const ctype = match?.type;
    if ((ctype === 'supplier' && CUSTOMER_SIDE.includes(intent)) || (ctype === 'customer' && SUPPLIER_SIDE.includes(intent))) {
      reasons.push('INTENT_CONTACT_TYPE_MISMATCH');
      forceConfirm = true;
    }

    if (conf >= cfg.autoThreshold && !forceConfirm) return finish('AUTO_EXECUTE', conf);
    if (conf >= cfg.confirmThreshold || forceConfirm) {
      // very low confidence even with a forced confirm → better to ask afresh
      if (conf < cfg.confirmThreshold * 0.6) { reasons.push('LOW_CONFIDENCE'); return finish('CLARIFY', conf); }
      return finish('CONFIRM', conf);
    }
    reasons.push('LOW_CONFIDENCE');
    return finish('CLARIFY', conf);
  }

  // ---- 4. Read-only intents (safe; never modify data) ----------------------
  if (READ_ONLY_INTENTS.includes(intent)) {
    if (intent === 'QUERY_BALANCE' && entities.name) {
      if (nameStatus === 'ambiguous') { reasons.push('NAME_AMBIGUOUS'); missing.push('contact'); return finish('CLARIFY', conf); }
      if (nameStatus === 'none') { reasons.push('CONTACT_NOT_FOUND'); missing.push('contact'); return finish('CLARIFY', conf); }
      conf *= NAME_FACTOR[nameStatus];
    }
    return finish(conf >= cfg.confirmThreshold ? 'AUTO_EXECUTE' : 'CLARIFY', conf);
  }

  // ---- 5. Contact management ---------------------------------------------
  if (intent === 'ADD_CONTACT') {
    if (!entities.name) { missing.push('name'); return finish('CLARIFY', conf); }
    if (nameStatus === 'exact' || nameStatus === 'strong') {
      reasons.push('CONTACT_MAY_EXIST');
      return finish('CONFIRM', conf);
    }
    entities.isNewContact = true;
    return finish(conf >= cfg.autoThreshold ? 'AUTO_EXECUTE' : 'CONFIRM', conf);
  }

  if (intent === 'UPDATE_CONTACT') {
    if (!entities.name) missing.push('name');
    if (!entities.phone && !entities.newName) missing.push('phone');
    if (nameStatus === 'none') { reasons.push('CONTACT_NOT_FOUND'); missing.push('contact'); }
    if (nameStatus === 'ambiguous') { reasons.push('NAME_AMBIGUOUS'); missing.push('contact'); }
    if (missing.length) return finish('CLARIFY', conf);
    return finish('CONFIRM', conf * (NAME_FACTOR[nameStatus] ?? 0.7));
  }

  // ---- 6. Undo / reminder -------------------------------------------------
  if (intent === 'SEND_REMINDER') {
    if (!entities.name) {
      // "sabko reminder bhejo" — backend decides recipients; confirm first
      reasons.push('REMINDER_ALL');
      return finish('CONFIRM', conf);
    }
    if (nameStatus === 'none' || nameStatus === 'ambiguous') {
      reasons.push(nameStatus === 'none' ? 'CONTACT_NOT_FOUND' : 'NAME_AMBIGUOUS');
      missing.push('contact');
      return finish('CLARIFY', conf);
    }
  }

  if (cfg.alwaysConfirm.includes(intent)) {
    reasons.push('SENSITIVE_ACTION');
    return finish(conf >= cfg.confirmThreshold * 0.6 ? 'CONFIRM' : 'CLARIFY', conf);
  }

  return finish(conf >= cfg.autoThreshold ? 'AUTO_EXECUTE' : 'CONFIRM', conf);
}

module.exports = { decide, reconcileAmount, sttFactor, formatINR, describeAction, DEFAULTS };
