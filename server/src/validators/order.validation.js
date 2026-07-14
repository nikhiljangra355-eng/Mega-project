const Joi = require('joi');
const { objectId, paginationQuery } = require('./common');

const place = {
  body: Joi.object({
    shippingAddress: Joi.object({
      line1: Joi.string().max(200).required(),
      city: Joi.string().max(100).required(),
      state: Joi.string().max(100).required(),
      postalCode: Joi.string().max(20).required(),
      country: Joi.string().max(60).required(),
    }).required(),
    paymentMethod: Joi.string().valid('cod', 'card', 'upi'),
  }),
};

const get = { params: Joi.object({ id: objectId.required() }) };

const listAll = {
  query: Joi.object({
    ...paginationQuery,
    status: Joi.string().valid('pending', 'paid', 'shipped', 'delivered', 'cancelled'),
  }),
};

const updateStatus = {
  params: Joi.object({ id: objectId.required() }),
  body: Joi.object({
    status: Joi.string().valid('paid', 'shipped', 'delivered', 'cancelled').required(),
  }),
};

module.exports = { place, get, listAll, updateStatus };
