/**
 * Decides which incoming WhatsApp messages the bot is allowed to act on.
 *
 * Pure logic on purpose: no client, no database. Everything is injected so the
 * rules can be unit tested without a phone or a network.
 */

const DEFAULT_DUPLICATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

/** "919876543210@c.us" or "+91 98765 43210" → "919876543210" */
const normalizeNumber = (value = '') => String(value).split('@')[0].replace(/\D/g, '');

const TEXT_TYPES = new Set(['chat']);
const VOICE_TYPES = new Set(['ptt', 'audio']);

/** 'text' | 'voice' | null */
const getMessageKind = (message) => {
  const type = message?.type;
  if (TEXT_TYPES.has(type)) return 'text';
  if (VOICE_TYPES.has(type)) return 'voice';
  return null;
};

const getMessageId = (message) => message?.id?._serialized || message?.id?.id || null;

const REASONS = Object.freeze({
  ACCEPTED: 'ACCEPTED',
  EMPTY_MESSAGE: 'EMPTY_MESSAGE',
  FROM_SELF: 'FROM_SELF',
  GROUP_MESSAGE: 'GROUP_MESSAGE',
  STATUS_BROADCAST: 'STATUS_BROADCAST',
  OWNER_NOT_CONFIGURED: 'OWNER_NOT_CONFIGURED',
  UNAUTHORIZED_SENDER: 'UNAUTHORIZED_SENDER',
  MISSING_MESSAGE_ID: 'MISSING_MESSAGE_ID',
  DUPLICATE: 'DUPLICATE',
  UNSUPPORTED_TYPE: 'UNSUPPORTED_TYPE',
});

/**
 * @param {object} options
 * @param {string} options.ownerNumber        WHATSAPP_OWNER_NUMBER
 * @param {string[]} [options.allowedNumbers] extra senders, if ever needed
 * @param {number} [options.duplicateTtlMs]   how long a message id stays "seen"
 */
const createMessageFilter = ({
  ownerNumber = '',
  allowedNumbers = [],
  duplicateTtlMs = DEFAULT_DUPLICATE_TTL_MS,
} = {}) => {
  const allowedSenders = new Set(
    [normalizeNumber(ownerNumber), ...allowedNumbers.map(normalizeNumber)].filter(Boolean),
  );

  /** message id → first seen timestamp */
  const seenMessages = new Map();

  const pruneSeen = () => {
    const cutoff = Date.now() - duplicateTtlMs;
    for (const [id, seenAt] of seenMessages) {
      if (seenAt < cutoff) seenMessages.delete(id);
    }
  };

  const evaluate = (message) => {
    if (!message) return { accepted: false, reason: REASONS.EMPTY_MESSAGE };

    // Never answer ourselves, and never act on our own outgoing messages.
    if (message.fromMe) return { accepted: false, reason: REASONS.FROM_SELF };

    const chatId = String(message.from || '');

    if (chatId === 'status@broadcast' || message.isStatus) {
      return { accepted: false, reason: REASONS.STATUS_BROADCAST };
    }

    if (chatId.endsWith('@g.us') || message.isGroup) {
      return { accepted: false, reason: REASONS.GROUP_MESSAGE };
    }

    // With no owner number configured, nothing is authorised.
    if (allowedSenders.size === 0) {
      return { accepted: false, reason: REASONS.OWNER_NOT_CONFIGURED };
    }

    if (!allowedSenders.has(normalizeNumber(chatId))) {
      return { accepted: false, reason: REASONS.UNAUTHORIZED_SENDER };
    }

    const kind = getMessageKind(message);
    if (!kind) return { accepted: false, reason: REASONS.UNSUPPORTED_TYPE };

    const messageId = getMessageId(message);
    if (!messageId) return { accepted: false, reason: REASONS.MISSING_MESSAGE_ID };

    // WhatsApp can deliver the same message twice (reconnects, session resets).
    pruneSeen();
    if (seenMessages.has(messageId)) {
      return { accepted: false, reason: REASONS.DUPLICATE, messageId };
    }

    seenMessages.set(messageId, Date.now());

    return { accepted: true, reason: REASONS.ACCEPTED, kind, messageId };
  };

  /** Test/debug helper: forget every remembered message id. */
  const resetSeenMessages = () => seenMessages.clear();

  return {
    evaluate,
    resetSeenMessages,
    allowedSenderCount: allowedSenders.size,
  };
};

module.exports = {
  createMessageFilter,
  normalizeNumber,
  getMessageKind,
  getMessageId,
  REASONS,
};
