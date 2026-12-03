/**
 * The two response envelopes used by every endpoint.
 *
 *   success: { success: true,  data: {}, message: 'Success' }
 *   error:   { success: false, error: { code, message } }
 */
const sendSuccess = (res, data = {}, message = 'Success', statusCode = 200) =>
  res.status(statusCode).json({ success: true, data, message });

const sendError = (res, statusCode, code, message, details) =>
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });

module.exports = { sendSuccess, sendError };
