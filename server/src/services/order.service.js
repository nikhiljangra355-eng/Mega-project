const mongoose = require('mongoose');
const Order = require('../models/order.model');
const Product = require('../models/product.model');
const Cart = require('../models/cart.model');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const { parsePagination, paginatedResponse } = require('../utils/pagination');
const { invalidateProductCache } = require('./product.service');
const { clearCart } = require('./cart.service');

/**
 * Atomically reserve stock for every item. Each decrement uses a CONDITIONAL
 * update (`stock >= qty` in the filter), so two concurrent checkouts can never
 * oversell — MongoDB applies each single-document update atomically. If any
 * item fails, previously reserved stock is compensated (restored).
 *
 * With USE_TRANSACTIONS=true (requires a replica set, e.g. Atlas) the whole
 * checkout instead runs in one multi-document ACID transaction.
 */
async function reserveStock(items, session) {
  const reserved = [];
  for (const item of items) {
    const res = await Product.updateOne(
      { _id: item.product, stock: { $gte: item.quantity }, isActive: true },
      { $inc: { stock: -item.quantity } },
      session ? { session } : {}
    );
    if (res.modifiedCount !== 1) {
      if (!session) {
        // Compensating action (saga-style rollback) for the non-transactional path.
        await Promise.all(
          reserved.map((r) =>
            Product.updateOne({ _id: r.product }, { $inc: { stock: r.quantity } })
          )
        );
      }
      throw ApiError.badRequest(`Insufficient stock for "${item.name}"`);
    }
    reserved.push(item);
  }
}

async function buildOrderItems(userId) {
  const cart = await Cart.findOne({ user: userId }).populate('items.product');
  if (!cart || cart.items.length === 0) throw ApiError.badRequest('Cart is empty');

  return cart.items
    .filter((i) => i.product && i.product.isActive)
    .map((i) => ({
      product: i.product._id,
      name: i.product.name, // snapshot: order history survives product edits
      price: i.product.price,
      quantity: i.quantity,
    }));
}

async function placeOrder(userId, { shippingAddress, paymentMethod = 'cod' }) {
  const items = await buildOrderItems(userId);
  if (items.length === 0) throw ApiError.badRequest('Cart is empty');
  const totalAmount = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const doc = {
    user: userId,
    items,
    totalAmount,
    shippingAddress,
    payment: { method: paymentMethod },
  };

  let order;
  if (env.useTransactions) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await reserveStock(items, session);
        [order] = await Order.create([doc], { session });
        await clearCart(userId, session);
      });
    } finally {
      await session.endSession();
    }
  } else {
    await reserveStock(items, null);
    try {
      order = await Order.create(doc);
    } catch (err) {
      // Order insert failed after stock was reserved — compensate.
      await Promise.all(
        items.map((i) => Product.updateOne({ _id: i.product }, { $inc: { stock: i.quantity } }))
      );
      throw err;
    }
    await clearCart(userId);
  }

  await invalidateProductCache();
  return order;
}

async function listMyOrders(userId, query) {
  const { page, limit, skip } = parsePagination(query);
  const [items, total] = await Promise.all([
    Order.find({ user: userId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Order.countDocuments({ user: userId }),
  ]);
  return paginatedResponse(items, total, { page, limit });
}

async function getOrder(orderId, requester) {
  const order = await Order.findById(orderId).lean();
  if (!order) throw ApiError.notFound('Order not found');
  // Owner or admin only — object-level authorization (protects against IDOR/BOLA).
  if (String(order.user) !== requester.id && requester.role !== 'admin') {
    throw ApiError.forbidden();
  }
  return order;
}

async function cancelOrder(orderId, requester) {
  const order = await Order.findById(orderId);
  if (!order) throw ApiError.notFound('Order not found');
  if (String(order.user) !== requester.id && requester.role !== 'admin') {
    throw ApiError.forbidden();
  }
  if (order.status !== 'pending') {
    throw ApiError.badRequest(`Cannot cancel an order in "${order.status}" state`);
  }
  order.status = 'cancelled';
  await order.save();
  // Return reserved stock to inventory.
  await Promise.all(
    order.items.map((i) => Product.updateOne({ _id: i.product }, { $inc: { stock: i.quantity } }))
  );
  await invalidateProductCache();
  return order;
}

// Admin: list all orders, optionally filtered by status.
async function listAllOrders(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = query.status ? { status: query.status } : {};
  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name email')
      .lean(),
    Order.countDocuments(filter),
  ]);
  return paginatedResponse(items, total, { page, limit });
}

const STATUS_FLOW = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

async function updateOrderStatus(orderId, status) {
  const order = await Order.findById(orderId);
  if (!order) throw ApiError.notFound('Order not found');
  if (!STATUS_FLOW[order.status].includes(status)) {
    throw ApiError.badRequest(`Illegal status transition: ${order.status} → ${status}`);
  }
  order.status = status;
  if (status === 'paid') order.payment.paidAt = new Date();
  await order.save();
  return order;
}

module.exports = {
  placeOrder,
  listMyOrders,
  getOrder,
  cancelOrder,
  listAllOrders,
  updateOrderStatus,
  STATUS_FLOW,
};
