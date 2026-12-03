'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

/**
 * Local speech-to-text. Two engines, both fully offline:
 *
 *   STT_ENGINE=faster-whisper (default)
 *     Spawns ONE persistent Python worker (whisper_worker.py) that keeps the
 *     model in memory; requests are sent as JSON lines. Model loads once.
 *
 *   STT_ENGINE=whisper-cpp
 *     Runs the whisper.cpp CLI per request (WHISPER_CPP_BIN, WHISPER_CPP_MODEL).
 *
 * Env (faster-whisper): PYTHON_BIN (default python3), WHISPER_MODEL, WHISPER_DEVICE,
 *   WHISPER_COMPUTE_TYPE, WHISPER_LANGUAGE (empty = auto; "hi" or "en" to force),
 *   WHISPER_ALLOWED_LANGS (default "hi,en"), STT_TIMEOUT_MS (default 120000)
 *
 * Output of transcribe():
 *   { text, language, languageProbability, avgLogprob, noSpeechProb, durationSec, segments, engine, ms }
 */

const ENGINE = process.env.STT_ENGINE || 'faster-whisper';
const PYTHON = process.env.PYTHON_BIN || 'python3';
const WORKER = path.join(__dirname, 'whisper_worker.py');
const TIMEOUT_MS = parseInt(process.env.STT_TIMEOUT_MS || '120000', 10);
const LOAD_TIMEOUT_MS = parseInt(process.env.STT_LOAD_TIMEOUT_MS || '600000', 10); // first run downloads model

// ---------------------------------------------------------------------------
// faster-whisper persistent worker
// ---------------------------------------------------------------------------

let worker = null;          // ChildProcess
let readyPromise = null;    // resolves when model loaded
const pending = new Map();  // id -> { resolve, reject, timer }
let buffer = '';

function startWorker() {
  if (readyPromise) return readyPromise;

  readyPromise = new Promise((resolve, reject) => {
    const proc = spawn(PYTHON, [WORKER], {
      env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    worker = proc;
    let ready = false;

    const loadTimer = setTimeout(() => {
      if (!ready) {
        reject(new Error('Whisper worker did not become ready in time'));
        proc.kill();
      }
    }, LOAD_TIMEOUT_MS);

    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buffer += chunk;
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }

        if (!ready && 'ready' in msg) {
          clearTimeout(loadTimer);
          if (msg.ready) { ready = true; resolve(msg); } else { reject(new Error(msg.error || 'Whisper worker failed')); }
          continue;
        }
        const p = pending.get(msg.id);
        if (p) {
          clearTimeout(p.timer);
          pending.delete(msg.id);
          if (msg.ok) p.resolve(msg); else p.reject(new Error(msg.error || 'transcription failed'));
        }
      }
    });

    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (d) => {
      if (process.env.STT_DEBUG === 'true') process.stderr.write(d);
    });

    const fail = (err) => {
      clearTimeout(loadTimer);
      for (const [, p] of pending) { clearTimeout(p.timer); p.reject(err); }
      pending.clear();
      worker = null;
      readyPromise = null; // allow restart on next call
      buffer = '';
      if (!ready) reject(err);
    };
    proc.on('error', (e) => fail(new Error(`Cannot start ${PYTHON}: ${e.message}`)));
    proc.on('exit', (code) => fail(new Error(`Whisper worker exited (code ${code})`)));
  });

  return readyPromise;
}

async function transcribeFasterWhisper(wavPath, { language } = {}) {
  await startWorker();
  const id = crypto.randomUUID();
  const lang = language ?? (process.env.WHISPER_LANGUAGE || null);
  const msg = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`STT timed out after ${TIMEOUT_MS}ms`));
    }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    worker.stdin.write(JSON.stringify({ id, path: wavPath, language: lang || null }) + '\n');
  });
  return {
    text: msg.text || '',
    language: msg.language || null,
    languageProbability: msg.language_probability ?? null,
    avgLogprob: msg.avg_logprob ?? null,
    noSpeechProb: msg.no_speech_prob ?? null,
    durationSec: msg.duration ?? null,
    forcedLanguage: !!msg.forced_language,
    segments: msg.segments || [],
    engine: 'faster-whisper',
    ms: msg.ms,
  };
}

// ---------------------------------------------------------------------------
// whisper.cpp CLI (alternative, no Python needed)
// ---------------------------------------------------------------------------

function transcribeWhisperCpp(wavPath, { language } = {}) {
  const bin = process.env.WHISPER_CPP_BIN || 'whisper-cli';
  const model = process.env.WHISPER_CPP_MODEL;
  if (!model) return Promise.reject(new Error('WHISPER_CPP_MODEL is not set (path to ggml-*.bin)'));
  const lang = language ?? (process.env.WHISPER_LANGUAGE || 'auto');
  const outBase = path.join(os.tmpdir(), `munim-stt-${crypto.randomUUID()}`);
  const args = ['-m', model, '-f', wavPath, '-l', lang, '-oj', '-of', outBase, '-np', '-bs', '5'];
  if (process.env.WHISPER_INITIAL_PROMPT) args.push('--prompt', process.env.WHISPER_INITIAL_PROMPT);

  const started = Date.now();
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    proc.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => { proc.kill('SIGKILL'); reject(new Error('whisper.cpp timed out')); }, TIMEOUT_MS);
    proc.on('error', (e) => { clearTimeout(timer); reject(new Error(`Cannot run ${bin}: ${e.message}`)); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      const jsonPath = `${outBase}.json`;
      if (code !== 0 || !fs.existsSync(jsonPath)) {
        return reject(new Error(`whisper.cpp failed (code ${code}): ${err.slice(-400)}`));
      }
      try {
        const out = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        fs.unlink(jsonPath, () => {});
        const segs = (out.transcription || []).map((s) => ({
          start: (s.offsets?.from ?? 0) / 1000,
          end: (s.offsets?.to ?? 0) / 1000,
          text: (s.text || '').trim(),
        }));
        resolve({
          text: segs.map((s) => s.text).join(' ').trim(),
          language: out.result?.language || (lang === 'auto' ? null : lang),
          languageProbability: null,
          avgLogprob: null,
          noSpeechProb: null,
          durationSec: segs.length ? segs[segs.length - 1].end : null,
          forcedLanguage: false,
          segments: segs,
          engine: 'whisper-cpp',
          ms: Date.now() - started,
        });
      } catch (e) {
        reject(e);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Transcribe a 16 kHz mono WAV file (use convert.toWav16kMono first).
 * @param {string} wavPath
 * @param {{ language?: 'hi'|'en'|null }} [opts]
 */
async function transcribe(wavPath, opts = {}) {
  if (!fs.existsSync(wavPath)) throw new Error(`Audio file not found: ${wavPath}`);
  const engine = opts.engine || ENGINE;
  if (engine === 'whisper-cpp') return transcribeWhisperCpp(wavPath, opts);
  return transcribeFasterWhisper(wavPath, opts);
}

/** Start the worker and load the model at server boot (optional but recommended). */
async function warmupStt() {
  if (ENGINE === 'whisper-cpp') return { ok: true, engine: ENGINE };
  const info = await startWorker();
  return { ok: true, engine: ENGINE, ...info };
}

function shutdownStt() {
  if (worker) {
    try { worker.stdin.end(); worker.kill(); } catch { /* ignore */ }
  }
  worker = null;
  readyPromise = null;
}

process.once('exit', shutdownStt);

module.exports = { transcribe, warmupStt, shutdownStt };
