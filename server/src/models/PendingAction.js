const mongoose = require('mongoose');

/**
 * A command the AI could not post on its own. The proposal is stored as data,
 * never posted until the owner confirms it in the dashboard.
 */
const PENDING_ACTION_STATUS = Object.freeze({
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED',
});

/**
 * Fixed reason codes. The UI maps each code to a fixed label; no generated
 * explanation is stored or shown.
 */
const PENDING_REASONS = Object.freeze({
  CONTACT_NOT_FOUND: 'CONTACT_NOT_FOUND',
  MULTIPLE_CONTACTS: 'MULTIPLE_CONTACTS',
  AMOUNT_UNCLEAR: 'AMOUNT_UNCLEAR',
  MISSING_INFORMATION: 'MISSING_INFORMATION',
  AMBIGUOUS_TYPE: 'AMBIGUOUS_TYPE',
  LOW_CONFIDENCE: 'LOW_CONFIDENCE',
  LARGE_AMOUNT: 'LARGE_AMOUNT',
  WEAK_NAME_MATCH: 'WEAK_NAME_MATCH',
});

const pendingActionSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
    voiceLogId: { type: mongoose.Schema.Types.ObjectId, ref: 'VoiceLog', default: null },
    waMessageId: { type: String, trim: true, default: null },
    senderNumber: { type: String, trim: true, default: null },
    reasonCode: {
      type: String,
      enum: Object.values(PENDING_REASONS),
      required: true,
    },
    // The editable proposal. Amounts stay in integer paise.
    proposed: {
      contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', default: null },
      contactName: { type: String, default: null },
      type: {
        type: String,
        enum: ['ADD_CREDIT', 'PAYMENT_RECEIVED', 'ADD_DEBIT', 'PAYMENT_MADE'],
        default: null,
      },
      amountPaise: { type: Number, default: null },
      note: { type: String, default: '', maxlength: 500 },
      date: { type: Date, default: Date.now },
    },
    // Exactly what the pipeline returned, kept for the review screen.
    extracted: {
      intent: { type: String, default: null },
      name: { type: String, default: null },
      amountPaise: { type: Number, default: null },
      note: { type: String, default: null },
      confidence: { type: Number, default: null },
      transcript: { type: String, default: '' },
    },
    // Competing contacts, so the owner can pick instead of guessing.
    candidates: [
      {
        _id: false,
        contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
        name: { type: String, default: null },
        score: { type: Number, default: null },
      },
    ],
    decision: {
      action: { type: String, default: null },
      confidence: { type: Number, default: null },
      reasons: { type: [String], default: [] },
      missing: { type: [String], default: [] },
    },
    status: {
      type: String,
      enum: Object.values(PENDING_ACTION_STATUS),
      default: PENDING_ACTION_STATUS.PENDING,
      index: true,
    },
    resolution: {
      entryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry', default: null },
      by: { type: String, default: null },
      at: { type: Date, default: null },
      note: { type: String, default: null },
    },
    whatsappNotice: {
      attempted: { type: Boolean, default: false },
      sent: { type: Boolean, default: false },
      at: { type: Date, default: null },
      error: { type: String, default: null },
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
    toJSON: { versionKey: false },
    toObject: { versionKey: false },
  },
);

pendingActionSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
pendingActionSchema.index(
  { ownerId: 1, waMessageId: 1 },
  { unique: true, partialFilterExpression: { waMessageId: { $type: 'string' } } },
);

const PendingAction = mongoose.model('PendingAction', pendingActionSchema);

module.exports = PendingAction;
module.exports.PENDING_ACTION_STATUS = PENDING_ACTION_STATUS;
module.exports.PENDING_REASONS = PENDING_REASONS;
