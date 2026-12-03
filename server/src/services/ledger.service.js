const mongoose = require('mongoose');
const { Contact, Entry, PendingAction, VoiceLog } = require('../models');
const { DIRECTION_BY_TYPE, ENTRY_SOURCES, ENTRY_TYPES } = require('../models/Entry');
const { supportsTransactions } = require('../config/db');
const AppError = require('../utils/AppError');

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const RECENT_TRANSACTION_LIMIT = 10;

// India has no daylight saving, so a fixed offset is exact.
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Midnight today in the shop's timezone, as a UTC Date. */
const startOfIndiaDay = (date = new Date()) => {
  const shifted = new Date(date.getTime() + INDIA_OFFSET_MS);
  const midnightUtc = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
  );
  return new Date(midnightUtc - INDIA_OFFSET_MS);
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const clampLimit = (value, fallback = DEFAULT_PAGE_SIZE) => {
  const parsed = Number(value);
  const safe = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
  return Math.min(Math.max(safe, 1), MAX_PAGE_SIZE);
};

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
    contactPhone: isPopulatedContact ? entry.contactId.phone ?? null : null,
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
const undoEntry = async ({ ownerId, entryId, by = 'OWNER', note }) => {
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
    // A readable note is preferred over the id the service would otherwise use.
    note: note || undefined,
    by,
  });
};

/**
 * Lifetime totals for one customer, in paise, straight from the entries.
 * Reversals are reported separately so the four user-facing totals stay
 * understandable after an undo.
 */
const getContactTotals = async (contactId, ownerId) => {
  // One row per transaction type; an empty array when there are no entries.
  const rows = await Entry.aggregate([
    {
      $match: {
        ownerId: toObjectId(ownerId, 'ownerId'),
        contactId: toObjectId(contactId, 'contactId'),
      },
    },
    {
      $group: {
        _id: '$type',
        amountPaise: { $sum: '$amountPaise' },
        count: { $sum: 1 },
        netPaise: { $sum: { $multiply: ['$amountPaise', '$direction'] } },
      },
    },
  ]);

  const byType = (type) => {
    const row = rows.find((entry) => entry._id === type);
    return row ? row.amountPaise : 0;
  };

  return {
    creditPaise: byType(ENTRY_TYPES.ADD_CREDIT),
    paymentsReceivedPaise: byType(ENTRY_TYPES.PAYMENT_RECEIVED),
    debitPaise: byType(ENTRY_TYPES.ADD_DEBIT),
    paymentsMadePaise: byType(ENTRY_TYPES.PAYMENT_MADE),
    reversedPaise: byType(ENTRY_TYPES.REVERSAL),
    entryCount: rows.reduce((total, row) => total + row.count, 0),
  };
};

const listEntries = async ({ ownerId, contactId, limit, page, type }) => {
  const contact = await findOwnedContact(contactId, ownerId);
  const owner = toObjectId(ownerId, 'ownerId');
  const safeLimit = clampLimit(limit);
  const currentPage = Math.max(1, Math.floor(Number(page) || 1));

  const filter = { ownerId: owner, contactId: contact._id };
  if (type) filter.type = String(type);

  const [entries, total, totals, reversals] = await Promise.all([
    Entry.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip((currentPage - 1) * safeLimit)
      .limit(safeLimit),
    Entry.countDocuments(filter),
    getContactTotals(contact._id, owner),
    // Which entries on this book already have a reversal, so the UI never
    // offers an undo that the service would reject.
    Entry.find({ ownerId: owner, contactId: contact._id, type: ENTRY_TYPES.REVERSAL })
      .select('reversesEntryId')
      .lean(),
  ]);

  return {
    contact: {
      id: String(contact._id),
      name: contact.name,
      phone: contact.phone,
      notes: contact.notes,
      balancePaise: contact.balancePaise,
      isActive: contact.isActive,
    },
    entries: entries.map(serializeEntry),
    reversedIds: reversals
      .filter((reversal) => reversal.reversesEntryId)
      .map((reversal) => String(reversal.reversesEntryId)),
    totals,
    count: entries.length,
    total,
    page: currentPage,
    limit: safeLimit,
    hasMore: currentPage * safeLimit < total,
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

/**
 * All-contact transaction search, used by the Ledger page. A name or phone
 * search is resolved against the owner's contacts first, so the entry query
 * itself stays indexed.
 */
const searchEntries = async ({
  ownerId,
  search,
  type,
  amountPaise,
  from,
  to,
  sort = 'newest',
  page = 1,
  limit,
  contactId,
}) => {
  const owner = toObjectId(ownerId, 'ownerId');
  const safeLimit = clampLimit(limit, 25);
  const currentPage = Math.max(1, Math.floor(Number(page) || 1));

  const filter = { ownerId: owner };
  if (type) filter.type = String(type);
  if (amountPaise !== undefined && amountPaise !== null && amountPaise !== '') {
    filter.amountPaise = Math.trunc(Number(amountPaise));
  }
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from);
    if (to) filter.date.$lte = new Date(to);
  }

  const constraints = [];
  if (contactId) constraints.push({ contactId: toObjectId(contactId, 'contactId') });

  if (search) {
    const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
    const matches = await Contact.find({
      ownerId: owner,
      $or: [{ name: pattern }, { phone: pattern }, { aliases: pattern }],
    })
      .select('_id')
      .lean();

    if (!matches.length) {
      return {
        entries: [],
        count: 0,
        total: 0,
        page: currentPage,
        limit: safeLimit,
        hasMore: false,
        totals: { netPaise: 0 },
      };
    }

    constraints.push({ contactId: { $in: matches.map((match) => match._id) } });
  }

  if (constraints.length) filter.$and = constraints;

  const sortSpec = sort === 'oldest' ? { date: 1, createdAt: 1 } : { date: -1, createdAt: -1 };

  const [entries, total, totals] = await Promise.all([
    Entry.find(filter)
      .sort(sortSpec)
      .skip((currentPage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('contactId', 'name phone'),
    Entry.countDocuments(filter),
    Entry.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          netPaise: { $sum: { $multiply: ['$amountPaise', '$direction'] } },
        },
      },
    ]),
  ]);

  return {
    entries: entries.map((entry) => serializeEntry(entry.toObject())),
    count: entries.length,
    total,
    page: currentPage,
    limit: safeLimit,
    hasMore: currentPage * safeLimit < total,
    totals: { netPaise: totals[0] ? totals[0].netPaise : 0 },
  };
};

/**
 * Everything the Overview needs, in one pass. Money totals keep the same shape
 * as before (paise integers); today's activity, pending count and voice counts
 * are added from their real collections.
 */
const getDashboardSummary = async (ownerId) => {
  const owner = toObjectId(ownerId, 'ownerId');
  const dayStart = startOfIndiaDay();

  const [[totals], [today], recentTransactions, pendingCount, [voiceCounts], lastLog, lastProcessed] =
    await Promise.all([
      Contact.aggregate([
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
            contactsWithDues: { $sum: { $cond: [{ $ne: ['$balancePaise', 0] }, 1, 0] } },
          },
        },
      ]),
      Entry.aggregate([
        { $match: { ownerId: owner, date: { $gte: dayStart } } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            creditPaise: {
              $sum: { $cond: [{ $eq: ['$type', 'ADD_CREDIT'] }, '$amountPaise', 0] },
            },
            receivedPaise: {
              $sum: { $cond: [{ $eq: ['$type', 'PAYMENT_RECEIVED'] }, '$amountPaise', 0] },
            },
            debitPaise: {
              $sum: { $cond: [{ $eq: ['$type', 'ADD_DEBIT'] }, '$amountPaise', 0] },
            },
            madePaise: {
              $sum: { $cond: [{ $eq: ['$type', 'PAYMENT_MADE'] }, '$amountPaise', 0] },
            },
            netPaise: { $sum: { $multiply: ['$amountPaise', '$direction'] } },
          },
        },
      ]),
      Entry.find({ ownerId: owner })
        .sort({ date: -1, createdAt: -1 })
        .limit(RECENT_TRANSACTION_LIMIT)
        .populate('contactId', 'name phone'),
      PendingAction.countDocuments({ ownerId: owner, status: 'PENDING' }),
      VoiceLog.aggregate([
        { $match: { ownerId: owner } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
            needsConfirmation: {
              $sum: { $cond: [{ $eq: ['$status', 'NEEDS_CONFIRMATION'] }, 1, 0] },
            },
          },
        },
      ]),
      VoiceLog.findOne({ ownerId: owner }).sort({ receivedAt: -1 }).select('receivedAt').lean(),
      VoiceLog.findOne({ ownerId: owner, status: 'COMPLETED' })
        .sort({ processedAt: -1 })
        .select('processedAt')
        .lean(),
    ]);

  return {
    totalLenaPaise: totals ? totals.totalLenaPaise : 0,
    totalDenaPaise: totals ? totals.totalDenaPaise : 0,
    totalContacts: totals ? totals.totalContacts : 0,
    contactsWithDues: totals ? totals.contactsWithDues : 0,
    recentTransactions: recentTransactions.map((entry) => serializeEntry(entry.toObject())),
    pendingCount,
    today: today
      ? {
          count: today.count,
          creditPaise: today.creditPaise,
          receivedPaise: today.receivedPaise,
          debitPaise: today.debitPaise,
          madePaise: today.madePaise,
          netPaise: today.netPaise,
          since: dayStart,
        }
      : {
          count: 0,
          creditPaise: 0,
          receivedPaise: 0,
          debitPaise: 0,
          madePaise: 0,
          netPaise: 0,
          since: dayStart,
        },
    voice: {
      total: voiceCounts ? voiceCounts.total : 0,
      completed: voiceCounts ? voiceCounts.completed : 0,
      failed: voiceCounts ? voiceCounts.failed : 0,
      needsConfirmation: voiceCounts ? voiceCounts.needsConfirmation : 0,
      lastReceivedAt: lastLog ? lastLog.receivedAt : null,
      lastProcessedAt: lastProcessed ? lastProcessed.processedAt : null,
    },
  };
};

module.exports = {
  applyTransaction,
  undoEntry,
  listEntries,
  searchEntries,
  getContactTotals,
  computeBalancePaise,
  recalculateContactBalance,
  getDashboardSummary,
  serializeEntry,
  startOfIndiaDay,
};
