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
const WORKER = path.join(__dirname, 'whisper_worker.py');
const TIMEOUT_MS = parseInt(process.env.STT_TIMEOUT_MS || '120000', 10);
const LOAD_TIMEOUT_MS = parseInt(process.env.STT_LOAD_TIMEOUT_MS || '600000', 10); // first run downloads model
const SERVER_ROOT = path.resolve(__dirname, '../..');

/**
 * Python interpreters to try, in order. On Windows "python3" is usually the
 * Microsoft Store stub, which opens the Store and never transcribes, so those
 * paths are skipped and each candidate is executed before it is trusted.
 */
function pythonCandidates() {
  const isWindows = process.platform === 'win32';
  const list = [];

  if (process.env.PYTHON_BIN) list.push(process.env.PYTHON_BIN);

  list.push(
    path.join(SERVER_ROOT, '.venv', 'Scripts', 'python.exe'),
    path.join(SERVER_ROOT, '.venv', 'bin', 'python3'),
    isWindows ? 'python' : 'python3',
    isWindows ? 'py' : 'python',
  );

  return [...new Set(list.filter((item) => item && !/[\\/]WindowsApps[\\/]/i.test(item)))];
}

function probePython(bin, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let proc;
    try {
      proc = spawn(bin, ['-c', 'import sys; print(sys.version.split()[0])'], {
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      return done(null);
    }

    let out = '';
    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      done(null);
    }, timeoutMs);

    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => { out += chunk; });
    proc.on('error', () => { clearTimeout(timer); done(null); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      done(code === 0 ? { bin, version: out.trim() } : null);
    });
    return undefined;
  });
}

let resolvedPython = null;
let pythonPromise = null;

/** The first interpreter that actually runs, or null. Cached after success. */
async function resolvePython() {
  if (resolvedPython) return resolvedPython;
  if (pythonPromise) return pythonPromise;

  pythonPromise = (async () => {
    for (const candidate of pythonCandidates()) {
      // eslint-disable-next-line no-await-in-loop
      const probe = await probePython(candidate);
      if (probe) {
        resolvedPython = probe;
        return probe;
      }
    }
    return null;
  })();

  try {
    return await pythonPromise;
  } finally {
    pythonPromise = null;
  }
}

const SETUP_HINT =
  'Create it with: python -m venv .venv ; .venv\\Scripts\\python -m pip install -r requirements-stt.txt '
  + '(macOS/Linux: .venv/bin/python). Set PYTHON_BIN to use another interpreter.';

// ---------------------------------------------------------------------------
// faster-whisper persistent worker
// ---------------------------------------------------------------------------

let worker = null;          // ChildProcess
let readyPromise = null;    // resolves when model loaded
const pending = new Map();  // id -> { resolve, reject, timer }
let buffer = '';

function startWorker() {
  if (readyPromise) return readyPromise;

  readyPromise = (async () => {
    if (ENGINE === 'whisper-cpp') return { ok: true, engine: ENGINE };
    const python = await resolvePython();
    if (!python) {
      throw new Error(
        `No usable Python interpreter found (tried: ${pythonCandidates().join(', ')}). ${SETUP_HINT}`,
      );
    }
    return startWorkerWith(python.bin);
  })();

  // A failed start must not be cached: the next message retries (useful right
  // after installing the model or the interpreter).
  readyPromise.catch(() => { readyPromise = null; });

  return readyPromise;
}

function startWorkerWith(pythonBin) {
  return new Promise((resolve, reject) => {
    const proc = spawn(pythonBin, [WORKER], {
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
    proc.on('error', (e) => fail(new Error(`Cannot start ${pythonBin}: ${e.message}`)));
    proc.on('exit', (code) => fail(new Error(`Whisper worker exited (code ${code})`)));
  });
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

/** Runs python and returns its trimmed stdout, or null on error/timeout. */
function probeImport(pythonBin, code, timeoutMs = 30000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let proc;
    try {
      proc = spawn(pythonBin, ['-c', code], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      return done(null);
    }

    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      done(null);
    }, timeoutMs);

    proc.stdout.setEncoding('utf8');
    proc.stderr.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => { out += chunk; });
    proc.stderr.on('data', (chunk) => { err += chunk; });
    proc.on('error', () => { clearTimeout(timer); done(null); });
    proc.on('close', (code2) => {
      clearTimeout(timer);
      done(code2 === 0 ? { output: out.trim() } : { output: null, error: err.trim().split('\n').slice(-2).join(' | ') });
    });
    return undefined;
  });
}

/**
 * Fast readiness check for the AI health endpoint: an interpreter exists and
 * faster-whisper imports. No model is loaded and nothing is downloaded.
 */
async function checkSttEnv() {
  const model = process.env.WHISPER_MODEL || 'small';

  if (ENGINE === 'whisper-cpp') {
    const bin = process.env.WHISPER_CPP_BIN || 'whisper-cli';
    const ok = Boolean(process.env.WHISPER_CPP_MODEL);
    return {
      ok,
      engine: ENGINE,
      model: process.env.WHISPER_CPP_MODEL || null,
      bin,
      error: ok ? undefined : 'WHISPER_CPP_MODEL is not set (path to a ggml-*.bin file)',
    };
  }

  const python = await resolvePython();
  if (!python) {
    return {
      ok: false,
      engine: ENGINE,
      python: null,
      candidates: pythonCandidates(),
      error: `No usable Python interpreter found. ${SETUP_HINT}`,
    };
  }

  const probe = await probeImport(
    python.bin,
    'import faster_whisper; print(getattr(faster_whisper, "__version__", "installed"))',
  );

  if (!probe || probe.output === null) {
    return {
      ok: false,
      engine: ENGINE,
      python: python.bin,
      pythonVersion: python.version,
      model,
      error: probe?.error
        ? `faster-whisper is not usable with ${python.bin}: ${probe.error}`
        : `faster-whisper is not installed for ${python.bin}. Run: ${python.bin} -m pip install -r requirements-stt.txt`,
    };
  }

  return {
    ok: true,
    engine: ENGINE,
    python: python.bin,
    pythonVersion: python.version,
    fasterWhisper: probe.output,
    model,
    note: `The ${model} model is downloaded on first transcription.`,
  };
}

function shutdownStt() {
  if (worker) {
    try { worker.stdin.end(); worker.kill(); } catch { /* ignore */ }
  }
  worker = null;
  readyPromise = null;
}

process.once('exit', shutdownStt);

module.exports = { transcribe, warmupStt, shutdownStt, checkSttEnv, resolvePython };
