const processing = require('../services/whatsappProcessing.service');
const { sendSuccess } = require('../utils/apiResponse');

const processChatInput = async (req, res) => {
  const result = await processing.processDashboardTextCommand({
    ownerId: req.owner.id,
    text: req.body.text,
    idempotencyKey: req.body.idempotencyKey,
  });

  return sendSuccess(
    res,
    result,
    result.duplicated ? 'This command was already submitted' : 'Chat command processed',
    result.processing ? 202 : 200,
  );
};

module.exports = { processChatInput };
