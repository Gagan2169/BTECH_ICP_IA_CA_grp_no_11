const mongoose = require('mongoose');

/**
 * One row per incoming WhatsApp message the AI layer attempted to read.
 * It is an audit trail, not a ledger: `entryId` points at what the ledger
 * service created. No storage path is persisted — audio is resolved from
 * config and served only through an authenticated endpoint.
 */
const VOICE_LOG_STATUS = Object.freeze({
  RECEIVED: 'RECEIVED',
  TRANSCRIBING: 'TRANSCRIBING',
  TRANSCRIBED: 'TRANSCRIBED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  NEEDS_CONFIRMATION: 'NEEDS_CONFIRMATION',
});

const voiceLogSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', default: null },
    source: { type: String, enum: ['WHATSAPP', 'DASHBOARD'], default: 'WHATSAPP' },
    waMessageId: { type: String, trim: true, default: null },
    idempotencyKey: { type: String, trim: true, default: null },
    kind: { type: String, enum: ['voice', 'text'], required: true },
    senderNumber: { type: String, trim: true, default: null },
    audio: {
      fileName: { type: String, default: null },
      mimetype: { type: String, default: null },
      durationSeconds: { type: Number, default: null },
      sizeBytes: { type: Number, default: null },
      retained: { type: Boolean, default: false },
    },
    transcript: {
      text: { type: String, default: '' },
      language: { type: String, default: null },
      engine: { type: String, default: null },
      avgLogprob: { type: Number, default: null },
    },
    ai: {
      intent: { type: String, default: null },
      confidence: { type: Number, default: null },
      name: { type: String, default: null },
      contactName: { type: String, default: null },
      contactCreated: { type: Boolean, default: false },
      amountPaise: { type: Number, default: null },
      amountSource: { type: String, default: null },
      note: { type: String, default: null },
      reasons: { type: [String], default: [] },
      missing: { type: [String], default: [] },
    },
    status: {
      type: String,
      enum: Object.values(VOICE_LOG_STATUS),
      default: VOICE_LOG_STATUS.RECEIVED,
      index: true,
    },
    errorMessage: { type: String, default: null, maxlength: 1000 },
    replyText: { type: String, default: null, maxlength: 2000 },
    entryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry', default: null },
    pendingActionId: { type: mongoose.Schema.Types.ObjectId, ref: 'PendingAction', default: null },
    receivedAt: { type: Date, default: Date.now },
    processedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    timings: {
      convert: { type: Number, default: null },
      stt: { type: Number, default: null },
      llm: { type: Number, default: null },
      total: { type: Number, default: null },
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
    toJSON: { versionKey: false },
    toObject: { versionKey: false },
  },
);

voiceLogSchema.index({ ownerId: 1, receivedAt: -1 });
voiceLogSchema.index({ ownerId: 1, status: 1, receivedAt: -1 });

// One log per WhatsApp message per owner: a redelivery updates the same row.
voiceLogSchema.index(
  { ownerId: 1, waMessageId: 1 },
  { unique: true, partialFilterExpression: { waMessageId: { $type: 'string' } } },
);
voiceLogSchema.index(
  { ownerId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

const VoiceLog = mongoose.model('VoiceLog', voiceLogSchema);

module.exports = VoiceLog;
module.exports.VOICE_LOG_STATUS = VOICE_LOG_STATUS;
