const mongoose = require('mongoose');
const { Contact, Entry } = require('../models');
const { DIRECTION_BY_TYPE, ENTRY_SOURCES, ENTRY_TYPES } = require('../models/Entry');
const { supportsTransactions } = require('../config/db');
const AppError = require('../utils/AppError');

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const RECENT_TRANSACTION_LIMIT = 10;

const toObjectId = (value, field) => {
  if (!mongoose.Types.ObjectId.isValid(String(value))) {
    throw AppError.invalidId(field);
  }
  return new mongoose.Types.ObjectId(String(value));
};

/**
 * Stable API shape for an entry. `contactId` may be populated (an object) when
 * it comes from the dashboard query, so both cases are handled.
 */
const serializeEntry = (entry) => {
  const isPopulatedContact =
    entry.contactId &&
    typeof entry.contactId === 'object' &&
    entry.contactId.name !== undefined;

  return {
    id: String(entry._id),
    ownerId: String(entry.ownerId),
    contactId: isPopulatedContact ? String(entry.contactId._id) : String(entry.contactId),
    contactName: isPopulatedContact ? entry.contactId.name : null,
    type: entry.type,
    amountPaise: entry.amountPaise,
    direction: entry.direction,
    note: entry.note || '',
    source: entry.source,
    date: entry.date,
    by: entry.by,
    reversesEntryId: entry.reversesEntryId ? String(entry.reversesEntryId) : null,
    externalId: entry.externalId || null,
    createdAt: entry.createdAt,
  };
};

const findOwnedContact = async (contactId, ownerId, { activeOnly = false } = {}) => {
  const filter = {
    _id: toObjectId(contactId, 'contactId'),
    ownerId: toObjectId(ownerId, 'ownerId'),
  };
  if (activeOnly) filter.isActive = true;

  const contact = await Contact.findOne(filter);
  if (!contact) {
    throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
  }
  return contact;
};

/**
 * The formula the whole ledger rests on:
 *   balancePaise = SUM(amountPaise * direction)
 *
 * Used to recompute a balance from the entries themselves, which is the
 * authoritative value.
 */
const computeBalancePaise = async (contactId, ownerId) => {
  const [result] = await Entry.aggregate([
    {
      $match: {
        contactId: toObjectId(contactId, 'contactId'),
        ownerId: toObjectId(ownerId, 'ownerId'),
      },
    },
    {
      $group: {
        _id: null,
        balancePaise: { $sum: { $multiply: ['$amountPaise', '$direction'] } },
      },
    },
  ]);

  return result ? result.balancePaise : 0;
};

const readStoredBalancePaise = async (contactId) => {
  const contact = await Contact.findById(contactId).select('balancePaise');
  return contact ? contact.balancePaise : 0;
};

/**
 * Builds the entry document and works out its direction. This is the only place
 * that decides whether a transaction increases or decreases a balance.
 */
const buildEntryDocument = async ({
  ownerId,
  contactId,
  type,
  amountPaise,
  note,
  source,
  date,
  by,
  externalId,
  reversesEntryId,
}) => {
  const owner = toObjectId(ownerId, 'ownerId');

  if (type === ENTRY_TYPES.REVERSAL) {
    if (!reversesEntryId) {
      throw AppError.validation('reversesEntryId is required when type is REVERSAL');
    }

    const original = await Entry.findOne({
      _id: toObjectId(reversesEntryId, 'reversesEntryId'),
      ownerId: owner,
    });

    if (!original) {
      throw AppError.notFound('ENTRY_NOT_FOUND', 'Original entry not found for this owner');
    }

    if (original.type === ENTRY_TYPES.REVERSAL) {
      throw AppError.conflict(
        'CANNOT_UNDO_REVERSAL',
        'A reversal entry cannot be undone. Record a new entry instead.',
      );
    }

    // A reversal copies the original amount and flips its direction, so the
    // balance returns exactly to the value it had before the entry.
    return {
      ownerId: owner,
      contactId: original.contactId,
      type: ENTRY_TYPES.REVERSAL,
      amountPaise: original.amountPaise,
      direction: -original.direction,
      note: note || `Reversal of entry ${original._id}`,
      source: source || ENTRY_SOURCES.SYSTEM,
      date: date || new Date(),
      by: by || 'OWNER',
      reversesEntryId: original._id,
      externalId: externalId || null,
    };
  }

  const direction = DIRECTION_BY_TYPE[type];
  if (!direction) {
    throw AppError.validation(`Unsupported transaction type: ${type}`);
  }

  // Guards the service for callers that skip HTTP validation (AI, WhatsApp).
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw AppError.validation('amountPaise must be a positive whole number of paise');
  }

  const contact = await findOwnedContact(contactId, ownerId, { activeOnly: true });

  return {
    ownerId: owner,
    contactId: contact._id,
    type,
    amountPaise,
    direction,
    note: note || '',
    source: source || ENTRY_SOURCES.DASHBOARD,
    date: date || new Date(),
    by: by || 'OWNER',
    reversesEntryId: null,
    externalId: externalId || null,
  };
};

/**
 * Replica set / mongos: the entry insert and the balance increment commit or
 * roll back together.
 */
const writeInTransaction = async (entryDoc, deltaPaise) => {
  const session = await mongoose.startSession();

  try {
    let created = null;

    await session.withTransaction(async () => {
      const [doc] = await Entry.create([entryDoc], { session });

      const update = await Contact.updateOne(
        { _id: entryDoc.contactId, ownerId: entryDoc.ownerId },
        { $inc: { balancePaise: deltaPaise } },
        { session },
      );

      if (update.matchedCount !== 1) {
        throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
      }

      created = doc;
    });

    if (!created) {
      throw AppError.conflict('TRANSACTION_ABORTED', 'The ledger write was aborted. Nothing was saved.');
    }

    return created;
  } finally {
    await session.endSession();
  }
};

/**
 * Standalone mongod has no multi-document transactions. Write the entry first,
 * then move the cached balance; if the balance update fails the entry is
 * removed again so a reader never sees an entry that was not counted.
 */
const writeWithCompensation = async (entryDoc, deltaPaise) => {
  const created = await Entry.create(entryDoc);

  try {
    const update = await Contact.updateOne(
      { _id: entryDoc.contactId, ownerId: entryDoc.ownerId },
      { $inc: { balancePaise: deltaPaise } },
    );

    if (update.matchedCount !== 1) {
      throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
    }
  } catch (error) {
    await Entry.deleteOne({ _id: created._id });
    throw error;
  }

  return created;
};

const duplicateResult = async (existingEntry) => ({
  entry: serializeEntry(existingEntry),
  balancePaise: await readStoredBalancePaise(existingEntry.contactId),
  duplicated: true,
});

/**
 * The single entry point for posting money. Dashboard, and later the AI and
 * WhatsApp controllers, all call this instead of writing entries themselves.
 */
const applyTransaction = async (input) => {
  const entryDoc = await buildEntryDocument(input);

  // amountPaise is always positive; direction decides which way it moves.
  const deltaPaise = entryDoc.amountPaise * entryDoc.direction;

  // Idempotency: a retried WhatsApp delivery must not post twice.
  if (entryDoc.externalId) {
    const existing = await Entry.findOne({
      ownerId: entryDoc.ownerId,
      externalId: entryDoc.externalId,
    });
    if (existing) return duplicateResult(existing);
  }

  let created;

  try {
    created = supportsTransactions()
      ? await writeInTransaction(entryDoc, deltaPaise)
      : await writeWithCompensation(entryDoc, deltaPaise);
  } catch (error) {
    // A concurrent retry can still lose the race on the unique index.
    if (error && error.code === 11000 && entryDoc.externalId) {
      const existing = await Entry.findOne({
        ownerId: entryDoc.ownerId,
        externalId: entryDoc.externalId,
      });
      if (existing) return duplicateResult(existing);
    }
    throw error;
  }

  return {
    entry: serializeEntry(created),
    balancePaise: await readStoredBalancePaise(entryDoc.contactId),
    duplicated: false,
  };
};

/**
 * Undo never edits or deletes the original entry. It posts a REVERSAL with the
 * opposite direction, keeping the full history intact.
 */
const undoEntry = async ({ ownerId, entryId, by = 'OWNER' }) => {
  const original = await Entry.findOne({
    _id: toObjectId(entryId, 'entryId'),
    ownerId: toObjectId(ownerId, 'ownerId'),
  });

  if (!original) {
    throw AppError.notFound('ENTRY_NOT_FOUND', 'Entry not found for this owner');
  }

  if (original.type === ENTRY_TYPES.REVERSAL) {
    throw AppError.conflict(
      'CANNOT_UNDO_REVERSAL',
      'A reversal entry cannot be undone. Record a new entry instead.',
    );
  }

  const alreadyReversed = await Entry.exists({ reversesEntryId: original._id });
  if (alreadyReversed) {
    throw AppError.conflict('ALREADY_REVERSED', 'This entry has already been reversed');
  }

  return applyTransaction({
    ownerId,
    type: ENTRY_TYPES.REVERSAL,
    reversesEntryId: original._id,
    by,
  });
};

const listEntries = async ({ ownerId, contactId, limit }) => {
  const contact = await findOwnedContact(contactId, ownerId);
  const parsedLimit = Number(limit);
  const safeLimit = Math.min(
    Math.max(Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : DEFAULT_PAGE_SIZE, 1),
    MAX_PAGE_SIZE,
  );

  const entries = await Entry.find({
    ownerId: toObjectId(ownerId, 'ownerId'),
    contactId: contact._id,
  })
    .sort({ date: -1, createdAt: -1 })
    .limit(safeLimit);

  return {
    contact: {
      id: String(contact._id),
      name: contact.name,
      balancePaise: contact.balancePaise,
      isActive: contact.isActive,
    },
    entries: entries.map(serializeEntry),
    count: entries.length,
  };
};

/**
 * Repairs a cached balance from the entries. Safe to call any time; it only
 * writes when the stored value disagrees with the computed one.
 */
const recalculateContactBalance = async (contactId, ownerId) => {
  const contact = await findOwnedContact(contactId, ownerId);
  const computed = await computeBalancePaise(contact._id, contact.ownerId);

  if (computed !== contact.balancePaise) {
    console.warn(
      `  ⚠ Balance drift on contact ${contact._id}: stored ${contact.balancePaise}, computed ${computed}. Repairing.`,
    );
    await Contact.updateOne(
      { _id: contact._id, ownerId: contact.ownerId },
      { $set: { balancePaise: computed } },
    );
  }

  return computed;
};

const getDashboardSummary = async (ownerId) => {
  const owner = toObjectId(ownerId, 'ownerId');

  const [totals] = await Contact.aggregate([
    // Deactivated contacts are included in the money totals on purpose: the
    // amount is still owed even after the customer is archived. Only the
    // contact count is limited to active contacts.
    { $match: { ownerId: owner } },
    {
      $group: {
        _id: null,
        // Lena = customers owe the shopkeeper (positive balances).
        totalLenaPaise: {
          $sum: { $cond: [{ $gt: ['$balancePaise', 0] }, '$balancePaise', 0] },
        },
        // Dena = the shopkeeper owes customers (negative balances, absolute).
        totalDenaPaise: {
          $sum: { $cond: [{ $lt: ['$balancePaise', 0] }, { $abs: '$balancePaise' }, 0] },
        },
        totalContacts: { $sum: { $cond: ['$isActive', 1, 0] } },
      },
    },
  ]);

  const recentTransactions = await Entry.find({ ownerId: owner })
    .sort({ date: -1, createdAt: -1 })
    .limit(RECENT_TRANSACTION_LIMIT)
    .populate('contactId', 'name');

  return {
    totalLenaPaise: totals ? totals.totalLenaPaise : 0,
    totalDenaPaise: totals ? totals.totalDenaPaise : 0,
    totalContacts: totals ? totals.totalContacts : 0,
    recentTransactions: recentTransactions.map((entry) => serializeEntry(entry.toObject())),
    // Pending actions belong to a later milestone; reported as 0, not faked.
    pendingCount: 0,
  };
};

module.exports = {
  applyTransaction,
  undoEntry,
  listEntries,
  computeBalancePaise,
  recalculateContactBalance,
  getDashboardSummary,
  serializeEntry,
};
