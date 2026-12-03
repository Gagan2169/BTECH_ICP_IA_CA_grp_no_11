const { getDatabaseHealth, getHealth } = require('../services/health.service');
const { sendSuccess } = require('../utils/apiResponse');

/**
 * GET /api/v1/health/ai
 * Reports whether the local pipeline can actually run: ffmpeg, the Ollama model
 * and the speech-to-text environment. Whisper is not loaded (that would
 * download a model) unless ?deep=true is passed.
 */
const aiHealthCheck = async (req, res) => {
  let pipeline = null;
  try {
    pipeline = require('../pipeline');
  } catch (error) {
    return sendSuccess(
      res,
      { ok: false, error: `AI pipeline unavailable: ${error.message}` },
      'AI pipeline is not installed',
    );
  }

  const result = await pipeline.healthCheck({
    includeStt: true,
    deep: String(req.query.deep) === 'true',
  });

  return sendSuccess(
    res,
    result,
    result.ok ? 'AI pipeline is ready' : 'AI pipeline is not ready',
  );
};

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

module.exports = { healthCheck, databaseHealthCheck, aiHealthCheck };
