/**
 * Error type that carries the API error `code` and HTTP status.
 * Controllers and services throw these; errorHandler turns them into JSON.
 */
class AppError extends Error {
  constructor(code, message, statusCode = 400, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    if (details) this.details = details;
  }

  static validation(message = 'Invalid input', details) {
    return new AppError('VALIDATION_ERROR', message, 400, details);
  }

  static invalidId(field = 'id') {
    return new AppError('INVALID_ID', `${field} is not a valid identifier`, 400);
  }

  static unauthorized(message = 'Authentication required') {
    return new AppError('UNAUTHORIZED', message, 401);
  }

  static forbidden(message = 'You do not have access to this resource') {
    return new AppError('FORBIDDEN', message, 403);
  }

  static notFound(code = 'NOT_FOUND', message = 'Resource not found') {
    return new AppError(code, message, 404);
  }

  static conflict(code = 'CONFLICT', message = 'Request conflicts with the current state') {
    return new AppError(code, message, 409);
  }
}

module.exports = AppError;
