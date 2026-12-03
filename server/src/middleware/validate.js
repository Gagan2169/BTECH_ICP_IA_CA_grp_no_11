const AppError = require('../utils/AppError');

/**
 * Validates a request property (body by default) with a Zod schema and replaces
 * it with the parsed value, so controllers only ever see clean input.
 */
const validate = (schema, property = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[property]);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.') || property,
      message: issue.message,
    }));

    return next(AppError.validation('Invalid input', details));
  }

  req[property] = result.data;
  return next();
};

module.exports = validate;
