'use strict';

/**
 * filters.js
 * Pure helper functions that decide whether an incoming WhatsApp message
 * should be processed or ignored. No WhatsApp client dependency here.
 */

const toInt = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/* -------------------------------------------------------------------------- */
/* Number helpers                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Converts anything like "+91 98765-43210", "919876543210@c.us" or
 * "09876543210" into plain digits with country code: "919876543210".
 * A 10-digit number gets WA_DEFAULT_COUNTRY_CODE (default "91") prepended.
 */
function normalizeNumber(input) {
  if (input === null || input === undefined) return '';

  let digits = String(input).split('@')[0].split(':')[0].replace(/\D/g, '');
  digits = digits.replace(/^0+/, '');
  if (!digits) return '';

  const defaultCc = (process.env.WA_DEFAULT_COUNTRY_CODE ?? '91').replace(/\D/g, '');
  if (defaultCc && digits.length === 10) digits = defaultCc + digits;

  return digits;
}

/* -------------------------------------------------------------------------- */
/* Owner whitelist                                                            */
/* -------------------------------------------------------------------------- */

let cachedOwners = null;

/** (Re)loads OWNER_NUMBERS="919876543210,918888888888" from the environment. */
function loadOwnerWhitelist() {
  const raw = process.env.OWNER_NUMBERS || '';
  cachedOwners = new Set(
    raw
      .split(',')
      .map((n) => normalizeNumber(n))
      .filter(Boolean)
  );
  return cachedOwners;
}

/**
 * True if the number is a whitelisted owner.
 * If OWNER_NUMBERS is empty, everyone is blocked unless WA_ALLOW_ALL=true
 * (safe by default).
 */
function isOwnerAllowed(number) {
  const owners = cachedOwners || loadOwnerWhitelist();
  const normalized = normalizeNumber(number);
  if (!normalized) return false;
  if (owners.size === 0) return process.env.WA_ALLOW_ALL === 'true';
  return owners.has(normalized);
}

/* -------------------------------------------------------------------------- */
/* Chat / message filters                                                     */
/* -------------------------------------------------------------------------- */

const isStatusBroadcast = (msg) =>
  msg.isStatus === true ||
  msg.from === 'status@broadcast' ||
  String(msg.from || '').endsWith('@broadcast');

const isGroupMessage = (msg) =>
  String(msg.from || '').endsWith('@g.us') ||
  String(msg.to || '').endsWith('@g.us') ||
  Boolean(msg.author);

const isNewsletter = (msg) => String(msg.from || '').endsWith('@newsletter');

/**
 * Returns a reason string if the message must be ignored, otherwise null.
 */
function getIgnoreReason(msg) {
  if (!msg) return 'empty';
  if (msg.fromMe) return 'own_message';
  if (isStatusBroadcast(msg)) return 'status_broadcast';
  if (isGroupMessage(msg)) return 'group_message';
  if (isNewsletter(msg)) return 'newsletter';
  if (isTooOld(msg)) return 'too_old';
  return null;
}

/** Optional: ignore messages older than WA_MAX_MESSAGE_AGE_SEC (0 = disabled). */
function isTooOld(msg) {
  const maxAge = toInt(process.env.WA_MAX_MESSAGE_AGE_SEC, 0);
  if (!maxAge || !msg.timestamp) return false;
  return Date.now() / 1000 - msg.timestamp > maxAge;
}

/* -------------------------------------------------------------------------- */
/* Message type                                                               */
/* -------------------------------------------------------------------------- */

const USER_CONTENT_TYPES = new Set([
  'image',
  'video',
  'document',
  'sticker',
  'location',
  'vcard',
  'multi_vcard',
]);

/**
 * 'text'        -> normal chat message
 * 'voice_note'  -> push-to-talk voice note (ptt)
 * 'audio'       -> uploaded audio file
 * 'unsupported' -> real user content we cannot handle (image, video, ...)
 * 'ignored'     -> system / protocol messages (reactions, notifications, ...)
 */
function getMessageKind(msg) {
  switch (msg.type) {
    case 'chat':
      return 'text';
    case 'ptt':
      return 'voice_note';
    case 'audio':
      return 'audio';
    default:
      return USER_CONTENT_TYPES.has(msg.type) ? 'unsupported' : 'ignored';
  }
}

/* -------------------------------------------------------------------------- */
/* Limits                                                                     */
/* -------------------------------------------------------------------------- */

const getLimits = () => ({
  maxAudioSeconds: toInt(process.env.WA_MAX_AUDIO_SECONDS, 120),
  maxMediaBytes: toInt(process.env.WA_MAX_MEDIA_MB, 16) * 1024 * 1024,
});

/* -------------------------------------------------------------------------- */
/* Duplicate guard                                                            */
/* -------------------------------------------------------------------------- */

/**
 * In-memory TTL cache of processed message IDs. WhatsApp can emit the same
 * message more than once (reconnects, history sync), so we remember IDs.
 * NOTE: this is per-process. For multiple server instances, also add a unique
 * index on messageId in the database layer.
 */
class DuplicateGuard {
  constructor({ ttlMs, maxEntries }) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.seen = new Map(); // id -> timestamp (insertion order = time order)
  }

  /** Returns true if already seen; otherwise records the id and returns false. */
  checkAndMark(id) {
    if (!id) return false;
    this._prune();
    if (this.seen.has(id)) return true;
    this.seen.set(id, Date.now());
    return false;
  }

  _prune() {
    const now = Date.now();
    for (const [id, ts] of this.seen) {
      if (now - ts > this.ttlMs) this.seen.delete(id);
      else break;
    }
    while (this.seen.size > this.maxEntries) {
      this.seen.delete(this.seen.keys().next().value);
    }
  }
}

let guard = null;

function isDuplicateMessage(messageId) {
  if (!guard) {
    guard = new DuplicateGuard({
      ttlMs: toInt(process.env.WA_DEDUP_TTL_MS, 10 * 60 * 1000),
      maxEntries: toInt(process.env.WA_DEDUP_MAX_ENTRIES, 5000),
    });
  }
  return guard.checkAndMark(messageId);
}

module.exports = {
  normalizeNumber,
  loadOwnerWhitelist,
  isOwnerAllowed,
  isStatusBroadcast,
  isGroupMessage,
  getIgnoreReason,
  getMessageKind,
  getLimits,
  isDuplicateMessage,
  DuplicateGuard,
};
