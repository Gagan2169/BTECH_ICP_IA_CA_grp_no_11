const AppError = require('../utils/AppError');

/** Reached only when no route matched the request. */
const notFound = (req, res, next) =>
  next(AppError.notFound('NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));

module.exports = notFound;
