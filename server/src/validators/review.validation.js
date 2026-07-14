const Joi = require('joi');
const { objectId, paginationQuery } = require('./common');

const create = {
  params: Joi.object({ productId: objectId.required() }),
  body: Joi.object({
    rating: Joi.number().integer().min(1).max(5).required(),
    comment: Joi.string().trim().max(2000).allow(''),
  }),
};

const list = {
  params: Joi.object({ productId: objectId.required() }),
  query: Joi.object({ ...paginationQuery }),
};

const remove = { params: Joi.object({ id: objectId.required() }) };

module.exports = { create, list, remove };
