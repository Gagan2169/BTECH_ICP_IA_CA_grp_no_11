const { getDatabaseHealth, getHealth } = require('../services/health.service');
const { sendSuccess } = require('../utils/apiResponse');

/** GET /api/v1/health */
const healthCheck = (req, res) => {
  const health = getHealth();
  return sendSuccess(res, health.data, health.message);
};

/** GET /api/v1/health/database */
const databaseHealthCheck = (req, res) => {
  const result = getDatabaseHealth();

  if (!result.isConnected) {
    // Keeps `data` in the body so the dashboard can name the failing store
    // while still using the standard error envelope.
    return res.status(503).json({
      success: false,
      data: result.data,
      error: { code: 'DATABASE_UNAVAILABLE', message: result.message },
    });
  }

  return sendSuccess(res, result.data, result.message);
};

module.exports = { healthCheck, databaseHealthCheck };
