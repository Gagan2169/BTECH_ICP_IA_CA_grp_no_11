const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const AppError = require('../utils/AppError');

/**
 * Verifies `Authorization: Bearer <token>` and exposes the authenticated owner
 * to the rest of the request as req.owner.id (and req.ownerId).
 */
const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(
      AppError.unauthorized('Provide a Bearer token in the Authorization header'),
    );
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);

    req.owner = { id: payload.sub, email: payload.email };
    req.ownerId = payload.sub;

    return next();
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError'
        ? 'Your session has expired. Sign in again.'
        : 'Invalid authentication token';

    return next(AppError.unauthorized(message));
  }
};

module.exports = { requireAuth };
