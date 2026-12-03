'use strict';

/**
 * Munim AI — local voice pipeline entry point.
 *
 *   audio ─▶ download ─▶ FFmpeg 16k mono WAV ─▶ faster-whisper ─▶ transcript
 *        ─▶ Ollama (JSON schema) ─▶ Zod ─▶ Hindi number parser + name match ─▶ decide ─▶ result JSON
 *
 * The backend calls processVoiceNote() / processText() and gets back a plain
 * JSON object. This module never touches the database: the backend passes in
 * the owner's contacts and acts on the returned decision.
 */

const download = require('./download');
const { toWav16kMono, checkFfmpeg } = require('./convert');
const { transcribe, warmupStt, shutdownStt, checkSttEnv } = require('./stt');
const { extractIntent, checkOllama, warmupLlm } = require('./llm');
const { extractAmounts, parseHindiNumber } = require('./hindiNumbers');
const { matchName } = require('./nameMatch');
const { decide } = require('./decide');
const schema = require('./schema');

/**
 * Text → structured result (after STT). Also usable for typed WhatsApp messages.
 *
 * @param {string} text
 * @param {object} [ctx]
 * @param {Array<{id, name, aliases?, phone?, type?}>} [ctx.contacts]  owner's contacts (from backend)
 * @param {object} [ctx.stt]       STT metadata (language, avgLogprob, noSpeechProb, durationSec)
 * @param {object} [ctx.decideOptions] threshold overrides
 */
async function processText(text, ctx = {}) {
  const contacts = ctx.contacts || [];
  const stt = { text: text || '', language: null, ...(ctx.stt || {}) };
  const timings = { ...(ctx.timings || {}) };

  const t0 = Date.now();
  const llm = await extractIntent(text, {
    contactNames: contacts.map((c) => c.name).filter(Boolean),
    language: stt.language,
  });
  timings.llm = Date.now() - t0;

  const parsed = extractAmounts(text);
  const nameResult = matchName(llm.data.name, contacts);
  const decision = decide({ stt, llm: llm.data, parsed, nameResult, options: ctx.decideOptions });

  const { entities, ...decisionOut } = decision;
  const result = {
    ok: llm.valid,
    decision: decisionOut,
    intent: llm.data.intent,
    entities,
    transcript: {
      text: stt.text,
      language: stt.language ?? null,
      languageProbability: stt.languageProbability ?? null,
      avgLogprob: stt.avgLogprob ?? null,
      noSpeechProb: stt.noSpeechProb ?? null,
      durationSec: stt.durationSec ?? null,
    },
    debug: {
      llm: { model: llm.model, raw: llm.raw, data: llm.data, error: llm.error },
      parser: parsed,
      nameMatch: nameResult,
      timings,
    },
  };
  if (!llm.valid) result.error = `LLM_FAILED: ${llm.error}`;
  return result;
}

/**
 * Full voice-note pipeline.
 *
 * @param {object} input  exactly one audio source:
 *   { mediaId }                         WhatsApp Cloud API media id
 *   { url, headers?, basicAuth? }       direct / Twilio URL
 *   { buffer | base64, mimeType? }      in-memory media (whatsapp-web.js / Baileys)
 *   { filePath }                        local file already on disk
 * @param {object} [ctx]  { contacts, decideOptions, keepFiles, language }
 * @returns {Promise<object>} see README "Result shape"
 */
async function processVoiceNote(input = {}, ctx = {}) {
  const timings = {};
  const temp = [];
  const started = Date.now();
  try {
    // 1. Get the audio file
    let src;
    if (input.filePath) src = { filePath: input.filePath, ms: 0 };
    else if (input.mediaId) src = await download.downloadWhatsAppMedia(input.mediaId, input);
    else if (input.url) src = await download.downloadFromUrl(input.url, input);
    else if (input.buffer || input.base64) src = await download.saveBuffer(input.buffer || input.base64, input.mimeType);
    else throw new Error('processVoiceNote: provide mediaId, url, buffer/base64 or filePath');
    if (!input.filePath) temp.push(src.filePath);
    timings.download = src.ms;

    // 2. Convert to 16 kHz mono WAV
    const conv = await toWav16kMono(src.filePath);
    temp.push(conv.wavPath);
    timings.convert = conv.ms;

    // 3. Speech-to-text
    const t = Date.now();
    const stt = await transcribe(conv.wavPath, { language: ctx.language });
    timings.stt = Date.now() - t;

    // 4-7. LLM + deterministic checks + decision
    const result = await processText(stt.text, {
      ...ctx,
      timings,
      stt: { ...stt, durationSec: stt.durationSec ?? conv.durationSec },
    });
    result.transcript.segments = stt.segments;
    result.transcript.engine = stt.engine;
    result.debug.timings.total = Date.now() - started;
    return result;
  } catch (err) {
    return failure(err, timings, Date.now() - started);
  } finally {
    if (!ctx.keepFiles) await download.cleanup(temp);
  }
}

function failure(err, timings, total) {
  return {
    ok: false,
    error: err.message,
    decision: {
      action: 'REJECT',
      confidence: 0,
      reasons: ['PIPELINE_ERROR'],
      missing: [],
      requiresConfirmation: false,
      replyText: 'Voice note process nahi ho paaya. Kripya dobara bhejein.',
    },
    intent: 'UNKNOWN',
    entities: {
      name: null, contactId: null, contactName: null, contactCandidates: [], isNewContact: false,
      amount: null, amountSource: 'none', amountOptions: [], note: null, phone: null, newName: null,
    },
    transcript: { text: '', language: null },
    debug: { timings: { ...timings, total } },
  };
}

/**
 * Health check for the /health route: ffmpeg + Ollama model + STT readiness.
 * The light form (default) checks that faster-whisper imports but loads no
 * model, so it is fast and downloads nothing. `deep: true` loads Whisper.
 */
async function healthCheck({ includeStt = false, deep = false } = {}) {
  const [ffmpeg, ollama] = await Promise.all([checkFfmpeg(), checkOllama()]);
  let stt = { ok: null, skipped: true };

  if (includeStt) {
    if (deep) {
      try { stt = await warmupStt(); } catch (e) { stt = { ok: false, error: e.message }; }
    } else {
      try { stt = await checkSttEnv(); } catch (e) { stt = { ok: false, error: e.message }; }
    }
  }

  return { ok: ffmpeg.ok && ollama.ok && stt.ok !== false, ffmpeg, ollama, stt };
}

/** Call at server start: loads Whisper + Ollama model into memory. */
async function warmup() {
  const out = {};
  await Promise.all([
    warmupStt().then((r) => { out.stt = r; }).catch((e) => { out.stt = { ok: false, error: e.message }; }),
    warmupLlm().then(() => { out.llm = { ok: true }; }).catch((e) => { out.llm = { ok: false, error: e.message }; }),
  ]);
  return out;
}

module.exports = {
  // main entry points
  processVoiceNote,
  processText,
  healthCheck,
  warmup,
  shutdown: shutdownStt,
  // building blocks
  download,
  toWav16kMono,
  transcribe,
  extractIntent,
  extractAmounts,
  parseHindiNumber,
  matchName,
  decide,
  schema,
};
