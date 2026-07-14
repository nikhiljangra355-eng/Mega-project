const Joi = require('joi');

const objectId = Joi.string()
  .pattern(/^[0-9a-fA-F]{24}$/)
  .message("'{#label}' must be a valid Mongo ObjectId");

const paginationQuery = {
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100),
};

module.exports = { objectId, paginationQuery };
