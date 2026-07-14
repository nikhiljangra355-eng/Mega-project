const orderService = require('../services/order.service');
const catchAsync = require('../utils/catchAsync');

const place = catchAsync(async (req, res) => {
  const order = await orderService.placeOrder(req.user.id, req.body);
  res.status(201).json({ success: true, data: { order } });
});

const listMine = catchAsync(async (req, res) => {
  const result = await orderService.listMyOrders(req.user.id, req.query);
  res.json({ success: true, data: result });
});

const get = catchAsync(async (req, res) => {
  const order = await orderService.getOrder(req.params.id, req.user);
  res.json({ success: true, data: { order } });
});

const cancel = catchAsync(async (req, res) => {
  const order = await orderService.cancelOrder(req.params.id, req.user);
  res.json({ success: true, data: { order } });
});

const listAll = catchAsync(async (req, res) => {
  const result = await orderService.listAllOrders(req.query);
  res.json({ success: true, data: result });
});

const updateStatus = catchAsync(async (req, res) => {
  const order = await orderService.updateOrderStatus(req.params.id, req.body.status);
  res.json({ success: true, data: { order } });
});

module.exports = { place, listMine, get, cancel, listAll, updateStatus };
