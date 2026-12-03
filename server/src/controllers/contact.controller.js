const { Contact, Entry } = require('../models');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');

const serializeContact = (contact) => ({
  id: String(contact._id),
  ownerId: String(contact.ownerId),
  name: contact.name,
  aliases: contact.aliases,
  phone: contact.phone,
  balancePaise: contact.balancePaise,
  isActive: contact.isActive,
  createdAt: contact.createdAt,
  updatedAt: contact.updatedAt,
});

// User input is used in a regex for search, so metacharacters are escaped.
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** GET /api/v1/contacts */
const listContacts = async (req, res) => {
  const { search, includeInactive } = req.query;

  const filter = { ownerId: req.owner.id };
  if (includeInactive !== 'true') filter.isActive = true;

  if (search) {
    const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ name: pattern }, { aliases: pattern }, { phone: pattern }];
  }

  const contacts = await Contact.find(filter).sort({ name: 1 });

  return sendSuccess(
    res,
    { contacts: contacts.map(serializeContact), count: contacts.length },
    'Success',
  );
};

/** POST /api/v1/contacts */
const createContact = async (req, res) => {
  const { name, phone, aliases } = req.body;

  const contact = await Contact.create({
    ownerId: req.owner.id,
    name,
    phone: phone ?? null,
    aliases: aliases ?? [],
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
  const { name, phone, aliases } = req.body;

  // balancePaise is deliberately not updatable: only entries move money.
  const contact = await Contact.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.owner.id },
    {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(aliases !== undefined ? { aliases } : {}),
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
