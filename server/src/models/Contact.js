const mongoose = require('mongoose');

const contactSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Owner',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Contact name is required'],
      trim: true,
      maxlength: 120,
    },
    // Names and spellings the AI parser may return for this person, e.g.
    // ["Naman", "Naman bhai", "नमन"]. Kept here so Member 2 can match a command.
    aliases: {
      type: [String],
      default: [],
    },
    phone: {
      type: String,
      trim: true,
      default: null,
    },
    // Free text the shopkeeper keeps about this customer (shop, address…).
    // Informational only: nothing calculates from it.
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    // Cached running balance in paise. Authoritative value is always
    // SUM(amountPaise * direction) over Entry — see ledger.service.js.
    balancePaise: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'balancePaise must be an integer number of paise',
      },
    },
    // Contacts are deactivated, not deleted, once they have entries.
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
    toJSON: { virtuals: true, versionKey: false },
    toObject: { virtuals: true, versionKey: false },
  },
);

// Fast lookup for the bot: a WhatsApp number resolves to one owner's contact.
contactSchema.index({ ownerId: 1, phone: 1 });
contactSchema.index({ ownerId: 1, isActive: 1, name: 1 });

module.exports = mongoose.model('Contact', contactSchema);
