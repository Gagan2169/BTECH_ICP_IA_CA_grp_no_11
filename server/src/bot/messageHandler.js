'use strict';

/**
 * messageHandler.js
 * Receives raw whatsapp-web.js messages, applies filters (group / status /
 * whitelist / duplicates), downloads voice-note media and hands a clean
 * payload to the pipeline function registered via registerPipeline().
 *
 * This file does NOT contain ledger / database / AI logic.
 */

const fs = require('fs/promises');
const path = require('path');

const filters = require('./filters');
const { reply } = require('./replies');

const log = {
  info: (...a) => console.log('[WA:handler]', ...a),
  warn: (...a) => console.warn('[WA:handler]', ...a),
  error: (...a) => console.error('[WA:handler]', ...a),
};

/* -------------------------------------------------------------------------- */
/* Pipeline registration                                                      */
/* -------------------------------------------------------------------------- */

let pipeline = null;

/**
 * Register the function that processes every accepted message.
 * It receives the payload described at the bottom of this file.
 */
function registerPipeline(fn) {
  if (typeof fn !== 'function') {
    throw new TypeError('registerPipeline expects a function');
  }
  pipeline = fn;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

// Process messages from the same sender one at a time, so ledger entries
// keep the order in which the owner sent them.
const queues = new Map();

function enqueue(key, task) {
  const previous = queues.get(key) || Promise.resolve();
  const next = previous.then(task, task);
  queues.set(key, next);
  next
    .catch(() => {})
    .finally(() => {
      if (queues.get(key) === next) queues.delete(key);
    });
  return next;
}

/** Sends a reply to the chat; never throws. */
async function safeReply(msg, text) {
  try {
    return await msg.reply(text);
  } catch (err) {
    log.warn('msg.reply failed, trying chat.sendMessage:', err.message);
    try {
      const chat = await msg.getChat();
      return await chat.sendMessage(text);
    } catch (err2) {
      log.error('Could not send reply:', err2.message);
      return null;
    }
  }
}

/**
 * Finds the sender's phone number. Newer WhatsApp versions may give an
 * "@lid" id instead of "@c.us", so we fall back to the Contact object.
 */
async function resolveSenderNumber(msg) {
  const from = String(msg.from || '');
  if (from.endsWith('@c.us')) return filters.normalizeNumber(from);

  try {
    const contact = await msg.getContact();
    if (contact && contact.number) return filters.normalizeNumber(contact.number);
  } catch (err) {
    log.warn('Could not resolve sender contact:', err.message);
  }
  return '';
}

function extensionFor(mimetype = '') {
  const m = mimetype.toLowerCase();
  if (m.includes('ogg') || m.includes('opus')) return '.ogg';
  if (m.includes('mpeg') || m.includes('mp3')) return '.mp3';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return '.m4a';
  if (m.includes('wav')) return '.wav';
  if (m.includes('webm')) return '.webm';
  return '.bin';
}

/* -------------------------------------------------------------------------- */
/* Main entry point (called by wa.client.js on every 'message' event)         */
/* -------------------------------------------------------------------------- */

async function handleIncomingMessage(msg) {
  try {
    const messageId = msg && msg.id && msg.id._serialized;
    if (!messageId) return { handled: false, reason: 'no_message_id' };

    // 1. Cheap filters first: own messages, groups, status, newsletters
    const ignoreReason = filters.getIgnoreReason(msg);
    if (ignoreReason) return { handled: false, reason: ignoreReason };

    // 2. Message type (ignore system messages silently)
    const kind = filters.getMessageKind(msg);
    if (kind === 'ignored') return { handled: false, reason: 'system_message' };

    // 3. Duplicate protection
    if (filters.isDuplicateMessage(messageId)) {
      log.info(`Duplicate ignored: ${messageId}`);
      return { handled: false, reason: 'duplicate' };
    }

    // 4. Owner whitelist
    const number = await resolveSenderNumber(msg);
    if (!filters.isOwnerAllowed(number)) {
      log.warn(`Blocked non-whitelisted sender: ${number || msg.from}`);
      if (process.env.WA_REPLY_TO_UNAUTHORIZED === 'true') {
        await safeReply(msg, reply('unauthorized'));
      }
      return { handled: false, reason: 'not_whitelisted' };
    }

    // 5. Process (sequentially per sender)
    await enqueue(number, () => processAcceptedMessage(msg, kind, number, messageId));
    return { handled: true };
  } catch (err) {
    log.error('Unexpected handler error:', err);
    return { handled: false, reason: 'error' };
  }
}

/* -------------------------------------------------------------------------- */
/* Processing of accepted messages                                            */
/* -------------------------------------------------------------------------- */

async function processAcceptedMessage(msg, kind, number, messageId) {
  try {
    const base = {
      source: 'whatsapp',
      messageId,
      from: msg.from,
      number,
      name: (msg._data && msg._data.notifyName) || null,
      type: kind, // 'text' | 'voice_note' | 'audio'
      timestamp: msg.timestamp ? new Date(msg.timestamp * 1000) : new Date(),
      receivedAt: new Date(),
      isForwarded: Boolean(msg.isForwarded),
      raw: msg, // original whatsapp-web.js Message (use sparingly)
      reply: (text) => safeReply(msg, text),
    };

    if (kind === 'unsupported') {
      await safeReply(msg, reply('unsupported'));
      return;
    }

    if (kind === 'text') {
      const text = (msg.body || '').trim();
      if (!text) return;

      // Tiny built-in commands, everything else goes to the pipeline
      const command = text.toLowerCase();
      if (command === '/help' || command === '/start') {
        await safeReply(msg, reply('help'));
        return;
      }
      if (command === '/ping') {
        await safeReply(msg, reply('pong'));
        return;
      }

      await runPipeline({ ...base, text, media: null });
      return;
    }

    // ---- voice_note / audio ------------------------------------------------
    const media = await downloadAudio(msg, base);
    if (!media) return; // a reply was already sent explaining the problem

    await runPipeline({ ...base, text: null, media });
  } catch (err) {
    log.error(`Failed to process ${messageId}:`, err);
    await safeReply(msg, reply('processingError'));
  }
}

async function downloadAudio(msg, base) {
  const { maxAudioSeconds, maxMediaBytes } = filters.getLimits();

  const durationSeconds = Number(msg.duration) || null;
  if (maxAudioSeconds && durationSeconds && durationSeconds > maxAudioSeconds) {
    await safeReply(msg, reply('audioTooLong', { maxSeconds: maxAudioSeconds }));
    return null;
  }

  if (process.env.WA_SEND_VOICE_ACK !== 'false') {
    await safeReply(msg, reply('voiceReceived'));
  }

  let downloaded;
  try {
    downloaded = await msg.downloadMedia();
  } catch (err) {
    log.error('downloadMedia failed:', err.message);
  }

  if (!downloaded || !downloaded.data) {
    await safeReply(msg, reply('downloadFailed'));
    return null;
  }

  const buffer = Buffer.from(downloaded.data, 'base64');
  if (maxMediaBytes && buffer.length > maxMediaBytes) {
    await safeReply(msg, reply('mediaTooLarge', { maxMb: Math.round(maxMediaBytes / 1048576) }));
    return null;
  }

  const mimetype = downloaded.mimetype || 'audio/ogg';
  const extension = extensionFor(mimetype);

  // Optional: save to disk if WA_MEDIA_DIR is set (handy for speech-to-text APIs).
  // The pipeline is responsible for deleting the file after use.
  let filePath = null;
  if (process.env.WA_MEDIA_DIR) {
    try {
      const dir = path.resolve(process.env.WA_MEDIA_DIR);
      await fs.mkdir(dir, { recursive: true });
      const safeId = base.messageId.replace(/[^a-zA-Z0-9_-]/g, '_');
      filePath = path.join(dir, `${safeId}${extension}`);
      await fs.writeFile(filePath, buffer);
    } catch (err) {
      log.warn('Could not save media to disk:', err.message);
      filePath = null;
    }
  }

  return {
    mimetype,
    extension,
    filename: downloaded.filename || `voice${extension}`,
    sizeBytes: buffer.length,
    durationSeconds,
    isVoiceNote: base.type === 'voice_note',
    buffer, // Node Buffer
    base64: downloaded.data, // same data as base64 string
    filePath, // null unless WA_MEDIA_DIR is set
  };
}

async function runPipeline(payload) {
  if (!pipeline) {
    log.warn('No pipeline registered. Call registerPipeline(fn) at server start.');
    await payload.reply(reply('noPipeline'));
    return;
  }

  try {
    await pipeline(payload);
  } catch (err) {
    log.error('Pipeline error:', err);
    await payload.reply(reply('processingError'));
  }
}

module.exports = { handleIncomingMessage, registerPipeline };

/* -------------------------------------------------------------------------- *
 * PIPELINE PAYLOAD
 * {
 *   source:      'whatsapp',
 *   messageId:   string,          // unique WhatsApp message id
 *   from:        string,          // raw WhatsApp id
 *   number:      string,          // sender digits with country code, e.g. "919876543210"
 *   name:        string | null,   // WhatsApp display name
 *   type:        'text' | 'voice_note' | 'audio',
 *   text:        string | null,   // set for text messages
 *   media: null | {              // set for voice / audio
 *     mimetype, extension, filename, sizeBytes, durationSeconds,
 *     isVoiceNote, buffer (Buffer), base64 (string), filePath (string | null)
 *   },
 *   timestamp:   Date,            // when the user sent it
 *   receivedAt:  Date,
 *   isForwarded: boolean,
 *   reply:       (text) => Promise,   // reply to this message
 *   raw:         whatsapp-web.js Message
 * }
 * -------------------------------------------------------------------------- */
