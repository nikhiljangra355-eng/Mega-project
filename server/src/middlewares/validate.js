const ApiError = require('../utils/ApiError');

/**
 * Validates req.body / req.query / req.params against a Joi schema object,
 * e.g. validate({ body: Joi.object({...}) }). Strips unknown keys so only
 * whitelisted fields ever reach the service layer (mass-assignment guard).
 */
const validate = (schema) => (req, res, next) => {
  const errors = [];
  ['params', 'query', 'body'].forEach((segment) => {
    if (!schema[segment]) return;
    const { value, error } = schema[segment].validate(req[segment], {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      errors.push(...error.details.map((d) => d.message.replace(/"/g, "'")));
    } else if (segment === 'query') {
      // Express 5 / some setups expose req.query via a getter — mutate keys instead of reassigning.
      Object.keys(req.query).forEach((k) => delete req.query[k]);
      Object.assign(req.query, value);
    } else {
      req[segment] = value;
    }
  });
  if (errors.length) return next(ApiError.badRequest('Validation failed', errors));
  return next();
};

module.exports = validate;
