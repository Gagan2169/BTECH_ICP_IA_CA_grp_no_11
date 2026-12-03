const pendingActionService = require('../services/pendingAction.service');
const { sendSuccess } = require('../utils/apiResponse');

const listActions = async (req, res) => {
  const result = await pendingActionService.list({
    ownerId: req.owner.id,
    status: req.query.status ?? 'PENDING',
    page: req.query.page,
    limit: req.query.limit,
  });

  return sendSuccess(res, result, 'Success');
};

const getAction = async (req, res) => {
  const action = await pendingActionService.getById(req.owner.id, req.params.id);
  return sendSuccess(res, { action }, 'Success');
};

/** Saves an edit to the proposal. Nothing is posted until confirm. */
const updateAction = async (req, res) => {
  const action = await pendingActionService.updateDraft({
    ownerId: req.owner.id,
    actionId: req.params.id,
    ...req.body,
  });

  return sendSuccess(res, { action }, 'Proposal updated. Confirm it to post the transaction.');
};

/** Confirms a proposal through the ledger service. Idempotent. */
const confirmAction = async (req, res) => {
  const result = await pendingActionService.confirm({
    ownerId: req.owner.id,
    actionId: req.params.id,
    overrides: req.body ?? {},
  });

  return sendSuccess(
    res,
    result,
    result.duplicated ? 'This action was already confirmed' : 'Transaction recorded',
    result.duplicated ? 200 : 201,
  );
};

const rejectAction = async (req, res) => {
  const action = await pendingActionService.reject({
    ownerId: req.owner.id,
    actionId: req.params.id,
    note: req.body?.note ?? null,
  });

  return sendSuccess(res, { action }, 'Action rejected. No transaction was recorded.');
};

module.exports = { listActions, getAction, updateAction, confirmAction, rejectAction };
