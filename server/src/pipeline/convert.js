'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * FFmpeg conversion: any WhatsApp audio (OGG/Opus, AAC, MP3, AMR, M4A…) →
 * 16 kHz, mono, 16-bit PCM WAV — the format Whisper expects.
 *
 * Env: FFMPEG_PATH (default "ffmpeg"), AUDIO_MAX_SECONDS (default 300)
 */

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const MAX_SECONDS = parseInt(process.env.AUDIO_MAX_SECONDS || '300', 10);

// Light cleanup: cut rumble below 80 Hz, normalise loudness (quiet shop recordings).
const DEFAULT_FILTER = 'highpass=f=80,dynaudnorm=f=150:g=15';

function runFfmpeg(args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const proc = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => { proc.kill('SIGKILL'); reject(new Error('ffmpeg timed out')); }, timeoutMs);
    proc.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(e.code === 'ENOENT' ? `ffmpeg not found (${FFMPEG}). Install FFmpeg or set FFMPEG_PATH.` : e.message));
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

/** Check ffmpeg is installed. */
async function checkFfmpeg() {
  try {
    await runFfmpeg(['-hide_banner', '-loglevel', 'error', '-version'], 5000);
    return { ok: true, path: FFMPEG };
  } catch (e) {
    return { ok: false, path: FFMPEG, error: e.message };
  }
}

module.exports = { toWav16kMono, checkFfmpeg, wavDurationSec };
