const ledgerService = require('../services/ledger.service');
const { sendSuccess } = require('../utils/apiResponse');

/** GET /api/v1/contacts/:id/entries */
const listContactEntries = async (req, res) => {
  const result = await ledgerService.listEntries({
    ownerId: req.owner.id,
    contactId: req.params.id,
    limit: req.query.limit,
  });

  return sendSuccess(res, result, 'Success');
};

/** POST /api/v1/contacts/:id/entries */
const createContactEntry = async (req, res) => {
  const result = await ledgerService.applyTransaction({
    ownerId: req.owner.id,
    contactId: req.params.id,
    ...req.body,
  });

  return sendSuccess(
    res,
    { entry: result.entry, balancePaise: result.balancePaise, duplicate: result.duplicated },
    result.duplicated ? 'Entry already recorded for this external id' : 'Entry recorded',
    result.duplicated ? 200 : 201,
  );
};

/** POST /api/v1/entries/:id/undo */
const undoEntry = async (req, res) => {
  const result = await ledgerService.undoEntry({
    ownerId: req.owner.id,
    entryId: req.params.id,
    note: req.body?.note,
  });

  return sendSuccess(
    res,
    {
      entry: result.entry,
      reversedEntryId: req.params.id,
      balancePaise: result.balancePaise,
    },
    'Entry reversed',
  );
};

/** GET /api/v1/entries */
const searchEntries = async (req, res) => {
  const query = req.validatedQuery ?? req.query;

  const result = await ledgerService.searchEntries({
    ownerId: req.owner.id,
    search: query.search,
    type: query.type,
    amountPaise: query.amountPaise,
    from: query.from,
    to: query.to,
    sort: query.sort,
    page: query.page,
    limit: query.limit,
    contactId: query.contactId,
  });

  return sendSuccess(res, result, 'Success');
};

/** GET /api/v1/dashboard */
const getDashboard = async (req, res) => {
  const summary = await ledgerService.getDashboardSummary(req.owner.id);

  // WhatsApp is an optional dependency: the dashboard renders without it.
  let whatsapp;
  try {
    const client = require('../bot/wa.client');
    const status = client.getWhatsAppStatus();
    whatsapp = {
      status: status.status,
      connected: status.connected,
      linkedNumber: status.linkedNumber ?? null,
      lastError: status.lastError ?? null,
    };
  } catch {
    whatsapp = {
      status: 'unavailable',
      connected: false,
      linkedNumber: null,
      lastError: 'WhatsApp module is not available',
    };
  }

  return sendSuccess(res, { ...summary, whatsapp }, 'Success');
};

module.exports = {
  listContactEntries,
  createContactEntry,
  undoEntry,
  searchEntries,
  getDashboard,
};
