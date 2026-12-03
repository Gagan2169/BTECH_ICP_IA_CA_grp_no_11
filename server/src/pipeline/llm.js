'use strict';

const fs = require('fs');
const path = require('path');
const { OLLAMA_FORMAT, normalizeLlmOutput } = require('./schema');

/**
 * Local LLM extraction via Ollama (http://localhost:11434). No cloud APIs.
 *
 * Uses Ollama structured outputs: the JSON schema is passed as `format`, so
 * the model is grammar-constrained to emit valid JSON with our fields.
 * Output is then validated/cleaned with Zod (schema.normalizeLlmOutput).
 *
 * Env:
 *   OLLAMA_URL          default http://127.0.0.1:11434
 *   OLLAMA_MODEL        default qwen2.5:7b-instruct
 *   OLLAMA_TIMEOUT_MS   default 60000
 *   OLLAMA_KEEP_ALIVE   default 30m  (keep model in RAM between voice notes)
 */

const CONFIG = {
  url: (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, ''),
  model: process.env.OLLAMA_MODEL || 'qwen2.5:7b-instruct',
  timeoutMs: parseInt(process.env.OLLAMA_TIMEOUT_MS || '60000', 10),
  keepAlive: process.env.OLLAMA_KEEP_ALIVE || '30m',
  numCtx: parseInt(process.env.OLLAMA_NUM_CTX || '4096', 10),
};

const PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'khata-system.md');
let cachedPrompt = null;

function loadSystemPrompt() {
  if (cachedPrompt === null || process.env.NODE_ENV === 'development') {
    cachedPrompt = fs.readFileSync(PROMPT_PATH, 'utf8');
  }
  return cachedPrompt;
}

function assertLocal(url) {
  const host = new URL(url).hostname;
  const local = ['localhost', '127.0.0.1', '::1', '0.0.0.0', 'ollama', 'host.docker.internal'];
  const isPrivate = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  if (!local.includes(host) && !isPrivate && process.env.OLLAMA_ALLOW_REMOTE !== 'true') {
    throw new Error(`OLLAMA_URL must point to a local/LAN Ollama (got ${host}). Set OLLAMA_ALLOW_REMOTE=true to override.`);
  }
}

async function ollamaFetch(endpoint, body, { timeoutMs = CONFIG.timeoutMs, method = 'POST' } = {}) {
  assertLocal(CONFIG.url);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${CONFIG.url}${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Ollama ${endpoint} HTTP ${res.status}: ${txt.slice(0, 300)}`);
    }
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`Ollama ${endpoint} timed out after ${timeoutMs}ms`);
    if (err.message === 'fetch failed' || (err.cause && err.cause.code === 'ECONNREFUSED')) {
      throw new Error(`Ollama not reachable at ${CONFIG.url}. Is "ollama serve" running?`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Pull the first {...} block out of a string (fallback if a model adds prose). */
function safeJsonParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const m = String(text).match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch { return null; }
  }
}

function buildUserMessage(transcript, { contactNames = [], language } = {}) {
  const lines = [];
  if (contactNames.length) {
    lines.push(`KNOWN CONTACTS: ${contactNames.slice(0, 80).join(', ')}`);
  }
  if (language) lines.push(`DETECTED LANGUAGE: ${language}`);
  lines.push(`Transcript: "${String(transcript).replace(/"/g, "'").trim()}"`);
  return lines.join('\n');
}

/**
 * Extract intent/entities from a transcript.
 *
 * @param {string} transcript
 * @param {{ contactNames?: string[], language?: string, model?: string, retries?: number }} [opts]
 * @returns {Promise<{ data: object, raw: string, valid: boolean, error?: string, model: string, ms: number }>}
 */
async function extractIntent(transcript, opts = {}) {
  const model = opts.model || CONFIG.model;
  const retries = opts.retries ?? 1;
  const started = Date.now();

  if (!transcript || !String(transcript).trim()) {
    const { data } = normalizeLlmOutput({ intent: 'UNKNOWN', confidence: 0 });
    return { data, raw: '', valid: true, model, ms: 0 };
  }

  const messages = [
    { role: 'system', content: loadSystemPrompt() },
    { role: 'user', content: buildUserMessage(transcript, opts) },
  ];

  let lastErr = null;
  let lastRaw = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await ollamaFetch('/api/chat', {
        model,
        messages,
        stream: false,
        format: OLLAMA_FORMAT,
        keep_alive: CONFIG.keepAlive,
        options: {
          temperature: 0,       // deterministic extraction
          top_p: 0.9,
          num_ctx: CONFIG.numCtx,
          seed: 42,
        },
      });
      lastRaw = res?.message?.content || '';
      const json = safeJsonParse(lastRaw);
      if (!json) throw new Error('LLM returned non-JSON output');
      const norm = normalizeLlmOutput(json);
      if (!norm.ok) throw new Error(`LLM JSON failed validation: ${norm.error}`);
      return { data: norm.data, raw: lastRaw, valid: true, model, ms: Date.now() - started };
    } catch (err) {
      lastErr = err;
      // connection problems won't fix themselves on retry
      if (/not reachable|must point to a local/.test(err.message)) break;
    }
  }

  const { data } = normalizeLlmOutput({ intent: 'UNKNOWN', confidence: 0 });
  return { data, raw: lastRaw, valid: false, error: lastErr?.message, model, ms: Date.now() - started };
}

/** Check Ollama is up and the model is pulled. */
async function checkOllama(model = CONFIG.model) {
  try {
    const tags = await ollamaFetch('/api/tags', null, { method: 'GET', timeoutMs: 5000 });
    const names = (tags.models || []).map((m) => m.name);
    const has = names.some((n) => n === model || n === `${model}:latest` || n.split(':')[0] === model);
    return { ok: has, url: CONFIG.url, model, available: names, error: has ? undefined : `Model not pulled. Run: ollama pull ${model}` };
  } catch (err) {
    return { ok: false, url: CONFIG.url, model, available: [], error: err.message };
  }
}

/** Load the model into memory so the first real voice note is fast. */
async function warmupLlm(model = CONFIG.model) {
  await ollamaFetch('/api/generate', { model, prompt: '', keep_alive: CONFIG.keepAlive }, { timeoutMs: 120000 });
}

module.exports = { extractIntent, checkOllama, warmupLlm, loadSystemPrompt, buildUserMessage, safeJsonParse, CONFIG };
