const mongoose = require('mongoose');

/**
 * Transaction types and their effect on the contact's balance.
 *
 * balancePaise = SUM(amountPaise * direction)
 *
 *  ADD_CREDIT        shopkeeper gives goods/money on credit → customer owes more → +1
 *  PAYMENT_RECEIVED  customer pays the shopkeeper           → balance drops      → -1
 *  ADD_DEBIT         shopkeeper owes the customer           → balance drops      → -1
 *  PAYMENT_MADE      shopkeeper pays the customer           → owes less          → +1
 *  REVERSAL          undo of an earlier entry; direction is the opposite of it
 */
const ENTRY_TYPES = Object.freeze({
  ADD_CREDIT: 'ADD_CREDIT',
  PAYMENT_RECEIVED: 'PAYMENT_RECEIVED',
  ADD_DEBIT: 'ADD_DEBIT',
  PAYMENT_MADE: 'PAYMENT_MADE',
  REVERSAL: 'REVERSAL',
});

// Direction contributed by each user-initiated type. REVERSAL is derived from
// the entry it reverses, so it is intentionally absent here.
const DIRECTION_BY_TYPE = Object.freeze({
  ADD_CREDIT: 1,
  PAYMENT_RECEIVED: -1,
  ADD_DEBIT: -1,
  PAYMENT_MADE: 1,
});

const ENTRY_SOURCES = Object.freeze({
  DASHBOARD: 'DASHBOARD',
  WHATSAPP: 'WHATSAPP',
  SYSTEM: 'SYSTEM',
});

const entrySchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Owner',
      required: true,
      index: true,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contact',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: Object.values(ENTRY_TYPES),
      required: true,
    },
    // Always a whole number of paise. Never rupees, never a float.
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'amountPaise must be greater than zero'],
      validate: {
        validator: Number.isInteger,
        message: 'amountPaise must be an integer number of paise',
      },
    },
    direction: {
      type: Number,
      enum: [1, -1],
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    source: {
      type: String,
      enum: Object.values(ENTRY_SOURCES),
      default: ENTRY_SOURCES.DASHBOARD,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    // Who recorded it: "OWNER", a member name, or "AI"/"WHATSAPP" later.
    by: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'OWNER',
    },
    // Set on the reversal entry only, pointing at the entry being undone.
    reversesEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Entry',
      default: null,
    },
    // WhatsApp message id (or any external id) used to make retries idempotent.
    externalId: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { virtuals: true, versionKey: false },
    toObject: { virtuals: true, versionKey: false },
  },
);

// An entry is never deleted — and an entry can only be reversed once.
entrySchema.index(
  { reversesEntryId: 1 },
  { unique: true, partialFilterExpression: { reversesEntryId: { $type: 'objectId' } } },
);

// A duplicated WhatsApp delivery must not create a second entry.
entrySchema.index(
  { ownerId: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } },
);

entrySchema.index({ ownerId: 1, contactId: 1, date: -1 });
entrySchema.index({ ownerId: 1, date: -1 });

const Entry = mongoose.model('Entry', entrySchema);

module.exports = Entry;
module.exports.ENTRY_TYPES = ENTRY_TYPES;
module.exports.DIRECTION_BY_TYPE = DIRECTION_BY_TYPE;
module.exports.ENTRY_SOURCES = ENTRY_SOURCES;
