const mongoose = require('mongoose');
const { Contact, Entry, PendingAction } = require('../models');
const { PENDING_REASONS } = require('../models/PendingAction');
const { config } = require('../config/env');
const ledgerService = require('./ledger.service');
const AppError = require('../utils/AppError');
const replies = require('../bot/replies');

/**
 * Pending actions: proposals the AI could not post on its own.
 *
 * Posting is idempotent twice over:
 *   1. the PENDING → COMPLETED transition is a single atomic update, so a
 *      double click cannot claim the same proposal twice;
 *   2. the ledger entry is written with externalId `pending:<id>`, so even a
 *      retry that slips past the claim cannot create a second transaction.
 */

const MONEY_TYPES = ['ADD_CREDIT', 'PAYMENT_RECEIVED', 'ADD_DEBIT', 'PAYMENT_MADE'];

const toObjectId = (value, field) => {
  if (!mongoose.Types.ObjectId.isValid(String(value))) throw AppError.invalidId(field);
  return new mongoose.Types.ObjectId(String(value));
};

const serialize = (action) => ({
  id: String(action._id),
  status: action.status,
  reasonCode: action.reasonCode,
  senderNumber: action.senderNumber,
  voiceLogId: action.voiceLogId ? String(action.voiceLogId) : null,
  proposed: {
    contactId: action.proposed?.contactId ? String(action.proposed.contactId) : null,
    contactName: action.proposed?.contactName ?? null,
    type: action.proposed?.type ?? null,
    amountPaise: action.proposed?.amountPaise ?? null,
    note: action.proposed?.note ?? '',
    date: action.proposed?.date ?? null,
  },
  extracted: {
    intent: action.extracted?.intent ?? null,
    name: action.extracted?.name ?? null,
    amountPaise: action.extracted?.amountPaise ?? null,
    note: action.extracted?.note ?? null,
    confidence: action.extracted?.confidence ?? null,
    transcript: action.extracted?.transcript ?? '',
  },
  candidates: (action.candidates || []).map((candidate) => ({
    contactId: candidate.contactId ? String(candidate.contactId) : null,
    name: candidate.name ?? null,
    score: candidate.score ?? null,
  })),
  decision: {
    action: action.decision?.action ?? null,
    confidence: action.decision?.confidence ?? null,
    reasons: action.decision?.reasons ?? [],
    missing: action.decision?.missing ?? [],
  },
  resolution: {
    entryId: action.resolution?.entryId ? String(action.resolution.entryId) : null,
    by: action.resolution?.by ?? null,
    at: action.resolution?.at ?? null,
    note: action.resolution?.note ?? null,
  },
  whatsappNotice: {
    attempted: action.whatsappNotice?.attempted ?? false,
    sent: action.whatsappNotice?.sent ?? false,
    at: action.whatsappNotice?.at ?? null,
    error: action.whatsappNotice?.error ?? null,
  },
  createdAt: action.createdAt,
  updatedAt: action.updatedAt,
});

const findOwned = async (ownerId, actionId) => {
  const action = await PendingAction.findOne({
    _id: toObjectId(actionId, 'pendingActionId'),
    ownerId: toObjectId(ownerId, 'ownerId'),
  });

  if (!action) throw AppError.notFound('PENDING_ACTION_NOT_FOUND', 'Pending action not found for this owner');
  return action;
};

const assertContact = async (contactId, ownerId) => {
  const contact = await Contact.findOne({
    _id: toObjectId(contactId, 'contactId'),
    ownerId: toObjectId(ownerId, 'ownerId'),
  });

  if (!contact) throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
  if (!contact.isActive) {
    throw AppError.conflict('CONTACT_ARCHIVED', 'This contact is archived. Restore or pick another contact.');
  }
  return contact;
};

const validateProposal = ({ type, amountPaise }) => {
  if (type !== undefined && type !== null && !MONEY_TYPES.includes(type)) {
    throw AppError.validation(
      'type must be ADD_CREDIT, PAYMENT_RECEIVED, ADD_DEBIT or PAYMENT_MADE',
    );
  }
  if (amountPaise !== undefined && amountPaise !== null) {
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      throw AppError.validation('amountPaise must be a positive whole number of paise');
    }
  }
};

const list = async ({ ownerId, status = 'PENDING', page = 1, limit = 25 }) => {
  const owner = toObjectId(ownerId, 'ownerId');
  const filter = { ownerId: owner };
  if (status !== 'all') filter.status = String(status);

  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const currentPage = Math.max(1, Math.floor(Number(page) || 1));

  const [actions, total, statusRows] = await Promise.all([
    PendingAction.find(filter)
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * safeLimit)
      .limit(safeLimit),
    PendingAction.countDocuments(filter),
    PendingAction.aggregate([
      { $match: { ownerId: owner } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const counts = { all: 0, PENDING: 0, COMPLETED: 0, REJECTED: 0 };
  statusRows.forEach((row) => {
    counts.all += row.count;
    if (counts[row._id] !== undefined) counts[row._id] = row.count;
  });

  return {
    actions: actions.map(serialize),
    count: actions.length,
    total,
    page: currentPage,
    limit: safeLimit,
    hasMore: currentPage * safeLimit < total,
    counts,
  };
};

const getById = async (ownerId, actionId) => serialize(await findOwned(ownerId, actionId));

/** Saves an edit to the proposal. Money only moves on confirm. */
const updateDraft = async ({ ownerId, actionId, contactId, type, amountPaise, note, date }) => {
  const action = await findOwned(ownerId, actionId);

  if (action.status !== 'PENDING') {
    throw AppError.conflict(
      'PENDING_ACTION_RESOLVED',
      `This action is already ${action.status.toLowerCase()} and cannot be edited.`,
    );
  }

  validateProposal({ type, amountPaise });

  if (contactId !== undefined) {
    const contact = await assertContact(contactId, ownerId);
    action.proposed.contactId = contact._id;
    action.proposed.contactName = contact.name;
  }
  if (type !== undefined) action.proposed.type = type;
  if (amountPaise !== undefined) action.proposed.amountPaise = amountPaise;
  if (note !== undefined) action.proposed.note = note;
  if (date !== undefined) action.proposed.date = date;

  await action.save();
  return serialize(action);
};

/**
 * Sends the "recorded" message on WhatsApp. Delivery failure never rolls back
 * money that was already posted; it is reported next to the action instead.
 */
const notifyWhatsApp = async (action, text) => {
  const recipient = action.senderNumber || config.whatsappOwnerNumber;
  if (!recipient) return { attempted: false, sent: false, at: null, error: null };

  let whatsapp = null;
  try {
    whatsapp = require('../bot/wa.client');
  } catch {
    return { attempted: false, sent: false, at: null, error: 'WhatsApp module is not available' };
  }

  if (!whatsapp.isReady()) {
    return {
      attempted: false,
      sent: false,
      at: null,
      error: `WhatsApp is not connected (${whatsapp.getWhatsAppStatus().status})`,
    };
  }

  try {
    await whatsapp.sendWhatsAppMessage(recipient, text);
    return { attempted: true, sent: true, at: new Date(), error: null };
  } catch (error) {
    return { attempted: true, sent: false, at: new Date(), error: error.message };
  }
};

const describePosted = (action, entry) => {
  const amount = (entry.amountPaise / 100).toLocaleString('en-IN');
  const name = action.proposed.contactName || 'Contact';
  switch (entry.type) {
    case 'ADD_CREDIT':
      return `${name} ke khate mein ₹${amount} udhaar likh diya.`;
    case 'PAYMENT_RECEIVED':
      return `${name} se ₹${amount} jama ho gaya.`;
    case 'ADD_DEBIT':
      return `${name} se ₹${amount} ka udhaar liya.`;
    case 'PAYMENT_MADE':
      return `${name} ko ₹${amount} diya.`;
    default:
      return 'Entry record ho gayi.';
  }
};

/**
 * Confirms a proposal and posts it through the ledger service.
 * Returns the existing entry (with duplicated: true) if it was already posted.
 */
/** Applies the owner's edits onto the stored proposal. */
const applyOverrides = async (action, overrides, ownerId) => {
  validateProposal(overrides);

  if (overrides.contactId !== undefined) {
    const contact = await assertContact(overrides.contactId, ownerId);
    action.proposed.contactId = contact._id;
    action.proposed.contactName = contact.name;
  }
  if (overrides.type !== undefined) action.proposed.type = overrides.type;
  if (overrides.amountPaise !== undefined) action.proposed.amountPaise = overrides.amountPaise;
  if (overrides.note !== undefined) action.proposed.note = overrides.note;
  if (overrides.date !== undefined) action.proposed.date = overrides.date;
};

const assertProposalComplete = (action) => {
  const { contactId, type, amountPaise } = action.proposed;
  const missing = [];
  if (!contactId) missing.push('contact');
  if (!type) missing.push('type');
  if (!amountPaise) missing.push('amount');

  if (missing.length) {
    throw AppError.validation(`Choose a ${missing.join(', ')} before confirming`, missing);
  }
};

/** Response for a proposal that already has its entry. */
const settledResult = async (action) => {
  const entry = action.resolution?.entryId
    ? await Entry.findById(action.resolution.entryId)
    : null;

  return {
    action: serialize(action),
    entry: entry ? ledgerService.serializeEntry(entry) : null,
    balancePaise: entry?.contactId
      ? (await Contact.findById(entry.contactId).select('balancePaise'))?.balancePaise ?? 0
      : 0,
    duplicated: true,
    whatsapp: action.whatsappNotice?.sent ?? false,
  };
};

/**
 * Writes the entry and records the outcome. `externalId` makes this safe to run
 * again: a resumed confirm can never create a second transaction.
 */
const postProposal = async ({ action, ownerId, by, resumed = false }) => {
  const result = await ledgerService.applyTransaction({
    ownerId,
    contactId: action.proposed.contactId,
    type: action.proposed.type,
    amountPaise: action.proposed.amountPaise,
    note: action.proposed.note,
    date: action.proposed.date,
    source: 'DASHBOARD',
    by,
    externalId: `pending:${action._id}`,
  });

  action.status = 'COMPLETED';
  action.resolution.entryId = result.entry.id;
  action.resolution.by = by;
  action.resolution.at = action.resolution.at ?? new Date();
  await action.save();

  const whatsappNotice = await notifyWhatsApp(
    action,
    [
      describePosted(action, result.entry),
      replies.updatedBalance(action.proposed.contactName, result.balancePaise),
    ].join('\n'),
  );
  action.whatsappNotice = whatsappNotice;
  await action.save();

  return {
    action: serialize(action),
    entry: result.entry,
    balancePaise: result.balancePaise,
    duplicated: result.duplicated || resumed,
    whatsapp: whatsappNotice.sent,
  };
};

const confirm = async ({ ownerId, actionId, overrides = {}, by = 'OWNER' }) => {
  const existing = await findOwned(ownerId, actionId);

  if (existing.status === 'REJECTED') {
    throw AppError.conflict('PENDING_ACTION_REJECTED', 'This action was rejected and cannot be confirmed.');
  }

  if (existing.status === 'COMPLETED' && existing.resolution?.entryId) {
    return settledResult(existing);
  }

  /**
   * A confirm that was interrupted (process restart, dropped connection)
   * leaves COMPLETED with no entry. That is finished here rather than being
   * reported as a silent success with no money recorded.
   */
  const isResume = existing.status === 'COMPLETED' && !existing.resolution?.entryId;

  await applyOverrides(existing, overrides, ownerId);
  assertProposalComplete(existing);

  // The claim below re-reads the document, so edits must be persisted first or
  // the ledger would be handed the untouched proposal.
  if (Object.keys(overrides).length) {
    await existing.save();
  }

  if (isResume) {
    return postProposal({ action: existing, ownerId, by, resumed: true });
  }

  // Claim the proposal atomically: a second click finds nothing to claim.
  const claimed = await PendingAction.findOneAndUpdate(
    { _id: existing._id, ownerId: existing.ownerId, status: 'PENDING' },
    { $set: { status: 'COMPLETED', 'resolution.by': by, 'resolution.at': new Date() } },
    { new: true },
  );

  if (!claimed) {
    const current = await findOwned(ownerId, actionId);

    if (current.status === 'REJECTED') {
      throw AppError.conflict('PENDING_ACTION_REJECTED', 'This action was rejected while confirming.');
    }
    if (current.status === 'COMPLETED' && current.resolution?.entryId) {
      return settledResult(current);
    }
    // Lost the claim to an interrupted confirm: finish that one instead.
    return postProposal({ action: current, ownerId, by, resumed: true });
  }

  try {
    return await postProposal({ action: claimed, ownerId, by });
  } catch (error) {
    // Nothing was written, so the proposal must be actionable again.
    await PendingAction.updateOne(
      { _id: existing._id, ownerId, status: 'COMPLETED', 'resolution.entryId': null },
      { $set: { status: 'PENDING' }, $unset: { 'resolution.by': '', 'resolution.at': '' } },
    );
    throw error;
  }
};

const reject = async ({ ownerId, actionId, by = 'OWNER', note = null }) => {
  const rejected = await PendingAction.findOneAndUpdate(
    { _id: toObjectId(actionId, 'pendingActionId'), ownerId: toObjectId(ownerId, 'ownerId'), status: 'PENDING' },
    { $set: { status: 'REJECTED', 'resolution.by': by, 'resolution.at': new Date(), 'resolution.note': note } },
    { new: true },
  );

  if (!rejected) {
    const current = await findOwned(ownerId, actionId);
    if (current.status === 'COMPLETED') {
      throw AppError.conflict(
        'PENDING_ACTION_COMPLETED',
        'This action was already confirmed and posted. Reverse the entry instead.',
      );
    }
    throw AppError.conflict('PENDING_ACTION_RESOLVED', `This action is already ${current.status.toLowerCase()}.`);
  }

  return serialize(rejected);
};

/** Used by the AI bridge. Upsert keeps a redelivered message to one proposal. */
const createProposal = async (fields) => {
  if (!Object.values(PENDING_REASONS).includes(fields.reasonCode)) {
    throw AppError.validation(`Unknown pending reason: ${fields.reasonCode}`);
  }

  if (fields.waMessageId) {
    return PendingAction.findOneAndUpdate(
      { ownerId: fields.ownerId, waMessageId: fields.waMessageId },
      { $setOnInsert: fields },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }

  return PendingAction.create(fields);
};

module.exports = {
  MONEY_TYPES,
  list,
  getById,
  updateDraft,
  confirm,
  reject,
  createProposal,
  serialize,
};
