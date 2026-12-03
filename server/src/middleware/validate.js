const AppError = require('../utils/AppError');

/**
 * Validates a request property (body by default) with a Zod schema and stores
 * the parsed value for the controller.
 *
 * `target` exists because Express 5 exposes req.query as a getter: replacing it
 * is not allowed, so a query schema is parsed from req.query into
 * req.validatedQuery instead.
 */
const validate = (schema, property = 'body', target = property) => (req, res, next) => {
  const result = schema.safeParse(req[property]);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.') || property,
      message: issue.message,
    }));

    return next(AppError.validation('Invalid input', details));
  }

  req[target] = result.data;
  return next();
};

module.exports = validate;
