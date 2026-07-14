const Joi = require('joi');
const { objectId, paginationQuery } = require('./common');

const list = {
  query: Joi.object({
    ...paginationQuery,
    q: Joi.string().max(100),
    category: Joi.string().max(50),
    brand: Joi.string().max(50),
    minPrice: Joi.number().min(0),
    maxPrice: Joi.number().min(0),
    sort: Joi.string().max(60),
  }),
};

const get = { params: Joi.object({ id: objectId.required() }) };

const create = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(200).required(),
    description: Joi.string().min(10).max(5000).required(),
    price: Joi.number().integer().min(0).required(),
    category: Joi.string().trim().max(50).required(),
    brand: Joi.string().trim().max(50),
    stock: Joi.number().integer().min(0).required(),
    images: Joi.array().items(Joi.string().uri()).max(10),
  }),
};

const update = {
  params: Joi.object({ id: objectId.required() }),
  body: Joi.object({
    name: Joi.string().trim().min(2).max(200),
    description: Joi.string().min(10).max(5000),
    price: Joi.number().integer().min(0),
    category: Joi.string().trim().max(50),
    brand: Joi.string().trim().max(50),
    stock: Joi.number().integer().min(0),
    images: Joi.array().items(Joi.string().uri()).max(10),
    isActive: Joi.boolean(),
  }).min(1),
};

module.exports = { list, get, create, update, remove: get };
