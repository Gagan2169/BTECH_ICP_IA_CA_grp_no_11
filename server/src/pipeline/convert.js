'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * FFmpeg conversion: any WhatsApp audio (OGG/Opus, AAC, MP3, AMR, M4A, WebM…) →
 * 16 kHz, mono, 16-bit PCM WAV — the format Whisper expects.
 *
 * The binary is looked for in this order, and each candidate is executed before
 * it is trusted:
 *   1. FFMPEG_PATH                explicit override
 *   2. ffmpeg-static              the binary shipped in node_modules
 *   3. "ffmpeg"                   whatever is on PATH
 *
 * Env: FFMPEG_PATH, AUDIO_MAX_SECONDS (default 300)
 */

const MAX_SECONDS = parseInt(process.env.AUDIO_MAX_SECONDS || '300', 10);

// Light cleanup: cut rumble below 80 Hz, normalise loudness (quiet shop recordings).
const DEFAULT_FILTER = 'highpass=f=80,dynaudnorm=f=150:g=15';

const SETUP_HINT =
  'Fix: run "npm install" in server/ (ffmpeg-static ships a binary), or install FFmpeg and set FFMPEG_PATH.';

/** Candidate binaries, in priority order. Duplicates are dropped. */
function ffmpegCandidates() {
  const list = [];

  if (process.env.FFMPEG_PATH) list.push(process.env.FFMPEG_PATH);

  try {
    // Required lazily: a missing optional dependency must not crash the API.
    // eslint-disable-next-line global-require, import/no-unresolved
    const bundled = require('ffmpeg-static');
    if (bundled) list.push(bundled);
  } catch {
    /* not installed — fall through to PATH */
  }

  list.push(process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  list.push('ffmpeg');

  return [...new Set(list.filter(Boolean))];
}

/** Runs the binary with -version and resolves true only if it really started. */
function canRun(bin, timeoutMs = 10000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let proc;
    try {
      proc = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-version'], {
        stdio: ['ignore', 'ignore', 'ignore'],
      });
    } catch {
      return done(false);
    }

    const timer = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      done(false);
    }, timeoutMs);

    proc.on('error', () => { clearTimeout(timer); done(false); });
    proc.on('close', (code) => { clearTimeout(timer); done(code === 0); });
    return undefined;
  });
}

let resolvedPath = null;
let resolvePromise = null;

/**
 * The first candidate that actually executes. Cached after success; a failed
 * lookup is not cached, so installing ffmpeg later starts working without a
 * server restart.
 */
async function resolveFfmpeg() {
  if (resolvedPath) return resolvedPath;
  if (resolvePromise) return resolvePromise;

  resolvePromise = (async () => {
    const candidates = ffmpegCandidates();

    for (const candidate of candidates) {
      // A relative name must not be treated as a file path on disk.
      const isPath = candidate.includes(path.sep) || candidate.includes('/');
      if (isPath && !fs.existsSync(candidate)) continue;
      if (await canRun(candidate)) {
        resolvedPath = candidate;
        return candidate;
      }
    }

    throw new Error(`ffmpeg not found. Tried: ${candidates.join(', ')}. ${SETUP_HINT}`);
  })();

  try {
    return await resolvePromise;
  } finally {
    resolvePromise = null;
  }
}

async function runFfmpeg(args, timeoutMs = 60000) {
  const bin = await resolveFfmpeg();

  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => { proc.kill('SIGKILL'); reject(new Error('ffmpeg timed out')); }, timeoutMs);
    proc.on('error', (e) => {
      clearTimeout(timer);
      // The binary ran when it was checked, so it disappearing mid-flight is a
      // genuine failure; report the path that was used.
      reject(new Error(`ffmpeg could not start (${bin}): ${e.message}`));
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.trim().split('\n').slice(-3).join(' | ')}`));
    });
  });
}

/** Duration of a 16-bit mono 16 kHz PCM WAV from its size (no ffprobe needed). */
function wavDurationSec(wavPath) {
  const { size } = fs.statSync(wavPath);
  return Math.max(0, (size - 44) / (16000 * 2));
}

/**
 * Convert audio to 16 kHz mono WAV.
 *
 * @param {string} inputPath
 * @param {{ outPath?: string, normalize?: boolean, maxSeconds?: number }} [opts]
 * @returns {Promise<{ wavPath: string, durationSec: number, ms: number }>}
 */
async function toWav16kMono(inputPath, opts = {}) {
  if (!inputPath || !fs.existsSync(inputPath)) throw new Error(`Input audio not found: ${inputPath}`);
  const started = Date.now();
  const outPath = opts.outPath || path.join(
    path.dirname(inputPath),
    `${path.basename(inputPath, path.extname(inputPath))}.16k.wav`,
  );
  const maxSeconds = opts.maxSeconds ?? MAX_SECONDS;

  const args = [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-i', inputPath,
    '-vn',                      // drop any video/cover art
    '-t', String(maxSeconds),   // hard cap on length
  ];
  if (opts.normalize !== false) args.push('-af', DEFAULT_FILTER);
  args.push(
    '-ac', '1',                 // mono
    '-ar', '16000',             // 16 kHz
    '-c:a', 'pcm_s16le',        // 16-bit PCM
    '-f', 'wav',
    outPath,
  );

  await runFfmpeg(args);
  if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 44) {
    throw new Error('ffmpeg produced an empty WAV (no audio stream?)');
  }
  return { wavPath: outPath, durationSec: Math.round(wavDurationSec(outPath) * 100) / 100, ms: Date.now() - started };
}

/** Check ffmpeg is available — reports the path that will be used. */
async function checkFfmpeg() {
  try {
    const bin = await resolveFfmpeg();
    return { ok: true, path: bin, source: process.env.FFMPEG_PATH && bin === process.env.FFMPEG_PATH ? 'FFMPEG_PATH' : (bin === 'ffmpeg' || bin === 'ffmpeg.exe' ? 'PATH' : 'bundled') };
  } catch (e) {
    return { ok: false, path: null, error: e.message };
  }
}

module.exports = { toWav16kMono, checkFfmpeg, resolveFfmpeg, wavDurationSec };
