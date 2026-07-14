const productService = require('../services/product.service');
const catchAsync = require('../utils/catchAsync');

const list = catchAsync(async (req, res) => {
  const result = await productService.listProducts(req.query);
  res.json({ success: true, data: result });
});

const get = catchAsync(async (req, res) => {
  const product = await productService.getProduct(req.params.id);
  res.json({ success: true, data: { product } });
});

const create = catchAsync(async (req, res) => {
  const product = await productService.createProduct(req.body, req.user.id);
  res.status(201).json({ success: true, data: { product } });
});

const update = catchAsync(async (req, res) => {
  const product = await productService.updateProduct(req.params.id, req.body);
  res.json({ success: true, data: { product } });
});

const remove = catchAsync(async (req, res) => {
  await productService.deleteProduct(req.params.id);
  res.status(204).send();
});

module.exports = { list, get, create, update, remove };
