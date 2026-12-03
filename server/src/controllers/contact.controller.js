const mongoose = require('mongoose');
const { Contact, Entry } = require('../models');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');

const serializeContact = (contact) => ({
  id: String(contact._id),
  ownerId: String(contact.ownerId),
  name: contact.name,
  aliases: contact.aliases,
  phone: contact.phone ?? null,
  notes: contact.notes ?? '',
  balancePaise: contact.balancePaise,
  isActive: contact.isActive,
  createdAt: contact.createdAt,
  updatedAt: contact.updatedAt,
});

const serializeLastEntry = (entry) =>
  entry
    ? {
        id: String(entry._id),
        type: entry.type,
        amountPaise: entry.amountPaise,
        direction: entry.direction,
        note: entry.note ?? '',
        date: entry.date,
      }
    : null;

// User input is used in a regex for search, so metacharacters are escaped.
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/v1/contacts?search=&side=lena|dena|settled&sort=name|balance-desc|
 * balance-asc&includeInactive=
 *
 * Each row carries the customer's latest entry, so the directory can show what
 * happened last without a second request per contact.
 */
const listContacts = async (req, res) => {
  const { search, includeInactive, side, sort } = req.query;

  const filter = { ownerId: new mongoose.Types.ObjectId(String(req.owner.id)) };
  if (includeInactive !== 'true') filter.isActive = true;

  if (side === 'lena') filter.balancePaise = { $gt: 0 };
  else if (side === 'dena') filter.balancePaise = { $lt: 0 };
  else if (side === 'settled') filter.balancePaise = 0;

  if (search) {
    const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ name: pattern }, { aliases: pattern }, { phone: pattern }];
  }

  const sortSpec =
    sort === 'balance-desc'
      ? { balancePaise: -1, name: 1 }
      : sort === 'balance-asc'
        ? { balancePaise: 1, name: 1 }
        : { name: 1 };

  const contacts = await Contact.aggregate([
    { $match: filter },
    { $sort: sortSpec },
    {
      $lookup: {
        from: 'entries',
        let: { contactId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$contactId', '$$contactId'] } } },
          { $sort: { date: -1, createdAt: -1 } },
          { $limit: 1 },
        ],
        as: 'lastEntry',
      },
    },
  ]);

  const rows = contacts.map((contact) => ({
    ...serializeContact(contact),
    lastEntry: serializeLastEntry(contact.lastEntry?.[0]),
  }));

  return sendSuccess(res, { contacts: rows, count: rows.length }, 'Success');
};

/** POST /api/v1/contacts */
const createContact = async (req, res) => {
  const { name, phone, aliases, notes } = req.body;

  const contact = await Contact.create({
    ownerId: req.owner.id,
    name,
    phone: phone ?? null,
    aliases: aliases ?? [],
    notes: notes ?? '',
  });

  return sendSuccess(res, { contact: serializeContact(contact) }, 'Contact created', 201);
};

/** GET /api/v1/contacts/:id */
const getContact = async (req, res) => {
  const contact = await Contact.findOne({ _id: req.params.id, ownerId: req.owner.id });

  if (!contact) {
    throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
  }

  return sendSuccess(res, { contact: serializeContact(contact) }, 'Success');
};

/** PUT /api/v1/contacts/:id */
const updateContact = async (req, res) => {
  const { name, phone, aliases, notes } = req.body;

  // balancePaise is deliberately not updatable: only entries move money.
  const contact = await Contact.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.owner.id },
    {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(aliases !== undefined ? { aliases } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
    { new: true, runValidators: true },
  );

  if (!contact) {
    throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
  }

  return sendSuccess(res, { contact: serializeContact(contact) }, 'Contact updated');
};

/**
 * DELETE /api/v1/contacts/:id
 *
 * Contacts are deactivated rather than removed. Entries keep pointing at them,
 * so the ledger history stays readable and Lena/Dena totals stay correct.
 */
const deleteContact = async (req, res) => {
  const contact = await Contact.findOne({ _id: req.params.id, ownerId: req.owner.id });

  if (!contact) {
    throw AppError.notFound('CONTACT_NOT_FOUND', 'Contact not found for this owner');
  }

  const entryCount = await Entry.countDocuments({
    contactId: contact._id,
    ownerId: req.owner.id,
  });

  contact.isActive = false;
  await contact.save();

  return sendSuccess(
    res,
    { contact: serializeContact(contact), entryCount },
    entryCount > 0
      ? 'Contact deactivated. Its entries and balance are kept.'
      : 'Contact deactivated.',
  );
};

module.exports = {
  listContacts,
  createContact,
  getContact,
  updateContact,
  deleteContact,
};
