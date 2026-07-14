const Joi = require('joi');

const password = Joi.string()
  .min(8)
  .max(128)
  .pattern(/[a-zA-Z]/)
  .pattern(/[0-9]/)
  .messages({
    'string.pattern.base': "'password' must contain at least one letter and one digit",
  });

const register = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(80).required(),
    email: Joi.string().email().lowercase().required(),
    password: password.required(),
  }),
};

const login = {
  body: Joi.object({
    email: Joi.string().email().lowercase().required(),
    password: Joi.string().required(),
  }),
};

const refresh = {
  body: Joi.object({
    refreshToken: Joi.string(), // optional — usually supplied via httpOnly cookie
  }),
};

module.exports = { register, login, refresh, password };
