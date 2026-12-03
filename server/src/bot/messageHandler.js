const fs = require('node:fs/promises');
const path = require('node:path');
const replies = require('./replies');

/**
 * Turns an accepted WhatsApp message into a processing request and sends the
 * reply. It never touches MongoDB or the ledger — the injected processing
 * service handles transcription, AI parsing, and any ledger operation.
 *
 * Payload contract handed to the AI module:
 *   text  → { text, source: 'WHATSAPP', waMessageId, from }
 *   voice → { audioPath, mimetype, durationSeconds, source: 'WHATSAPP', waMessageId, from, receivedAt }
 *
 * A processor resolves to `{ reply?, handled?, ... }`. `reply` is sent back to
 * the sender; anything else is ignored here and returned to the caller.
 */

const MIME_EXTENSIONS = {
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/amr': 'amr',
};

const extensionFor = (mimetype = '') => {
  const base = String(mimetype).split(';')[0].trim().toLowerCase();
  return MIME_EXTENSIONS[base] || base.split('/')[1] || 'bin';
};

/** Keep the stored filename predictable and safe. */
const fileNameFor = (messageId, mimetype) =>
  `${String(messageId).replace(/[^a-zA-Z0-9._-]/g, '_')}.${extensionFor(mimetype)}`;

const createMessageHandler = ({
  sendMessage,
  processTextCommand,
  processVoiceNote,
  mediaDirectory,
  downloadMedia = (message) => message.downloadMedia(),
  log = console,
  keepAudioFiles = false,
}) => {
  if (typeof sendMessage !== 'function') throw new Error('sendMessage is required');

  const replyWith = async (to, text) => {
    if (!text || typeof text !== 'string' || !text.trim()) return;
    await sendMessage(to, text);
  };

  const saveVoiceNote = async (message, messageId) => {
    const media = await downloadMedia(message);
    if (!media?.data) return null;

    await fs.mkdir(mediaDirectory, { recursive: true });
    const filePath = path.join(mediaDirectory, fileNameFor(messageId, media.mimetype));
    await fs.writeFile(filePath, Buffer.from(media.data, 'base64'));

    return { filePath, mimetype: media.mimetype || null };
  };

  const handleText = async ({ message, messageId, from }) => {
    const payload = {
      text: message.body,
      source: 'WHATSAPP',
      waMessageId: messageId,
      from,
    };

    const result = await processTextCommand(payload);
    await replyWith(from, result?.reply);

    return { outcome: 'text_processed', payload, result };
  };

  const handleVoice = async ({ message, messageId, from }) => {
    const saved = await saveVoiceNote(message, messageId);

    if (!saved) {
      await replyWith(from, replies.downloadFailed());
      return { outcome: 'voice_download_failed', waMessageId: messageId, from };
    }

    const payload = {
      audioPath: saved.filePath,
      mimetype: saved.mimetype,
      durationSeconds: message.duration ?? null,
      source: 'WHATSAPP',
      waMessageId: messageId,
      from,
      receivedAt: new Date().toISOString(),
    };

    try {
      const result = await processVoiceNote(payload);
      await replyWith(from, result?.reply);
      return { outcome: 'voice_processed', payload, result };
    } finally {
      // Private audio is removed once processing has had its chance to read it.
      if (!keepAudioFiles) {
        await fs.unlink(saved.filePath).catch(() => {});
      }
    }
  };

  const handle = async ({ message, kind, messageId }) => {
    const from = String(message.from || '');

    try {
      if (kind === 'text') return await handleText({ message, messageId, from });
      if (kind === 'voice') return await handleVoice({ message, messageId, from });

      await replyWith(from, replies.unsupportedType());
      return { outcome: 'unsupported', kind, waMessageId: messageId };
    } catch (error) {
      log.error(`  ✖ WhatsApp handler failed for ${messageId}: ${error.message}`);
      // A failed processor must not leave the sender without an answer.
      await replyWith(from, replies.processingFailed()).catch(() => {});
      return { outcome: 'error', waMessageId: messageId, error: error.message };
    }
  };

  return { handle, saveVoiceNote };
};

module.exports = { createMessageHandler, extensionFor, fileNameFor };
