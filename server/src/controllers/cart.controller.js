const cartService = require('../services/cart.service');
const catchAsync = require('../utils/catchAsync');

const get = catchAsync(async (req, res) => {
  const cart = await cartService.getCart(req.user.id);
  res.json({ success: true, data: { cart } });
});

const addItem = catchAsync(async (req, res) => {
  const cart = await cartService.addItem(req.user.id, req.body);
  res.status(201).json({ success: true, data: { cart } });
});

const updateItem = catchAsync(async (req, res) => {
  const cart = await cartService.updateItem(req.user.id, req.params.productId, req.body.quantity);
  res.json({ success: true, data: { cart } });
});

const removeItem = catchAsync(async (req, res) => {
  const cart = await cartService.removeItem(req.user.id, req.params.productId);
  res.json({ success: true, data: { cart } });
});

module.exports = { get, addItem, updateItem, removeItem };
