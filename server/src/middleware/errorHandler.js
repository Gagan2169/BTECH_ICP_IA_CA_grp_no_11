const { config } = require('../config/env');
const AppError = require('../utils/AppError');
const { sendError } = require('../utils/apiResponse');

const DUPLICATE_KEY_ERRORS = {
  email: ['EMAIL_IN_USE', 'An account with this email already exists'],
  externalId: ['DUPLICATE_ENTRY', 'An entry with this external id already exists'],
  reversesEntryId: ['ALREADY_REVERSED', 'This entry has already been reversed'],
};

/**
 * Single place where every thrown or forwarded error becomes JSON.
 * Express 5 forwards rejected promises here, so controllers stay plain async.
 */
// eslint-disable-next-line no-unused-vars -- Express identifies error middleware by arity.
const errorHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof AppError) {
    return sendError(res, error.statusCode, error.code, error.message, error.details);
  }

  if (error.type === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the allowed size');
  }

  if (error.name === 'ValidationError' && error.errors) {
    const details = Object.values(error.errors).map((fieldError) => ({
      path: fieldError.path,
      message: fieldError.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid input', details);
  }

  if (error.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', `${error.path} is not a valid identifier`);
  }

  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || error.keyValue || {})[0] || 'field';
    const [code, message] = DUPLICATE_KEY_ERRORS[field] || [
      'DUPLICATE_KEY',
      `A record with this ${field} already exists`,
    ];
    return sendError(res, 409, code, message);
  }

  console.error(`  ✖ ${req.method} ${req.originalUrl} → ${error.message}`);
  console.error(error.stack);

  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    config.isProduction ? 'Something went wrong' : error.message,
  );
};

module.exports = errorHandler;
