const Joi = require('joi');
const { objectId } = require('./common');

const addItem = {
  body: Joi.object({
    productId: objectId.required(),
    quantity: Joi.number().integer().min(1).max(99).required(),
  }),
};

const updateItem = {
  params: Joi.object({ productId: objectId.required() }),
  body: Joi.object({
    quantity: Joi.number().integer().min(1).max(99).required(),
  }),
};

const removeItem = { params: Joi.object({ productId: objectId.required() }) };

module.exports = { addItem, updateItem, removeItem };
