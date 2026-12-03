'use strict';

const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

/**
 * Get WhatsApp voice-note audio onto local disk.
 * Works with whichever WhatsApp integration the bot/ module uses:
 *
 *   downloadWhatsAppMedia(mediaId)        – Meta WhatsApp Cloud API (media id from webhook)
 *   downloadFromUrl(url, { headers })     – Twilio MediaUrl, or any direct URL
 *   saveBuffer(bufferOrBase64, mimeType)  – whatsapp-web.js / Baileys (media already in memory)
 *
 * All return { filePath, mimeType, bytes, ms }. This only fetches the audio
 * file; no AI happens here.
 *
 * Env: WHATSAPP_TOKEN, WHATSAPP_API_VERSION (default v21.0), AUDIO_TMP_DIR, AUDIO_MAX_BYTES (16MB)
 */

const TMP_DIR = process.env.AUDIO_TMP_DIR || path.join(os.tmpdir(), 'munim-audio');
const MAX_BYTES = parseInt(process.env.AUDIO_MAX_BYTES || String(16 * 1024 * 1024), 10);
const GRAPH = 'https://graph.facebook.com';

const EXT_BY_MIME = {
  'audio/ogg': '.ogg', 'audio/opus': '.opus', 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3',
  'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac', 'audio/amr': '.amr',
  'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/webm': '.webm', 'video/mp4': '.mp4',
};

function extFor(mime) {
  const base = String(mime || '').split(';')[0].trim().toLowerCase();
  return EXT_BY_MIME[base] || '.ogg'; // WhatsApp voice notes are OGG/Opus
}

async function ensureTmpDir() {
  await fsp.mkdir(TMP_DIR, { recursive: true });
  return TMP_DIR;
}

function newPath(mime) {
  return path.join(TMP_DIR, `vn-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${extFor(mime)}`);
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, redirect: 'follow' });
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`Download timed out: ${url}`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function writeResponse(res, mimeHint) {
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  const len = parseInt(res.headers.get('content-length') || '0', 10);
  if (len > MAX_BYTES) throw new Error(`Audio too large (${len} bytes)`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error(`Audio too large (${buf.length} bytes)`);
  if (!buf.length) throw new Error('Downloaded audio is empty');
  const mime = mimeHint || res.headers.get('content-type') || 'audio/ogg';
  await ensureTmpDir();
  const filePath = newPath(mime);
  await fsp.writeFile(filePath, buf);
  return { filePath, mimeType: mime, bytes: buf.length };
}

/**
 * Meta WhatsApp Cloud API: media id → URL → bytes.
 * @param {string} mediaId  message.audio.id from the webhook
 * @param {{ token?: string, apiVersion?: string }} [opts]
 */
async function downloadWhatsAppMedia(mediaId, opts = {}) {
  const started = Date.now();
  const token = opts.token || process.env.WHATSAPP_TOKEN;
  const ver = opts.apiVersion || process.env.WHATSAPP_API_VERSION || 'v21.0';
  if (!token) throw new Error('WHATSAPP_TOKEN not set');
  if (!mediaId) throw new Error('mediaId is required');

  const auth = { Authorization: `Bearer ${token}` };
  const metaRes = await fetchWithTimeout(`${GRAPH}/${ver}/${encodeURIComponent(mediaId)}`, { headers: auth });
  if (!metaRes.ok) throw new Error(`WhatsApp media lookup failed: HTTP ${metaRes.status}`);
  const meta = await metaRes.json();
  if (!meta.url) throw new Error('WhatsApp media lookup returned no url');
  if (meta.file_size && meta.file_size > MAX_BYTES) throw new Error(`Audio too large (${meta.file_size} bytes)`);

  const fileRes = await fetchWithTimeout(meta.url, { headers: auth });
  const out = await writeResponse(fileRes, meta.mime_type);
  return { ...out, ms: Date.now() - started };
}

/**
 * Generic URL download (Twilio MediaUrl etc).
 * Twilio: downloadFromUrl(url, { basicAuth: [ACCOUNT_SID, AUTH_TOKEN] })
 */
async function downloadFromUrl(url, opts = {}) {
  const started = Date.now();
  const headers = { ...(opts.headers || {}) };
  if (opts.basicAuth) {
    headers.Authorization = 'Basic ' + Buffer.from(`${opts.basicAuth[0]}:${opts.basicAuth[1]}`).toString('base64');
  }
  const res = await fetchWithTimeout(url, { headers }, opts.timeoutMs);
  const out = await writeResponse(res, opts.mimeType);
  return { ...out, ms: Date.now() - started };
}

/**
 * Save media that is already in memory (whatsapp-web.js: msg.downloadMedia() → {data(base64), mimetype};
 * Baileys: downloadMediaMessage() → Buffer).
 */
async function saveBuffer(data, mimeType = 'audio/ogg') {
  const started = Date.now();
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'base64');
  if (!buf.length) throw new Error('Empty audio buffer');
  if (buf.length > MAX_BYTES) throw new Error(`Audio too large (${buf.length} bytes)`);
  await ensureTmpDir();
  const filePath = newPath(mimeType);
  await fsp.writeFile(filePath, buf);
  return { filePath, mimeType, bytes: buf.length, ms: Date.now() - started };
}

/** Delete temp files (call in finally). Never throws. */
async function cleanup(...paths) {
  await Promise.all(
    paths.flat().filter(Boolean).map((p) => fsp.unlink(p).catch(() => {})),
  );
}

module.exports = { downloadWhatsAppMedia, downloadFromUrl, saveBuffer, cleanup, ensureTmpDir, TMP_DIR };
