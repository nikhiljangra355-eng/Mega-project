const Cart = require('../models/cart.model');
const Product = require('../models/product.model');
const ApiError = require('../utils/ApiError');

/** Returns the cart with live product data and computed totals. */
async function getCart(userId) {
  const cart = await Cart.findOne({ user: userId }).populate(
    'items.product',
    'name price images stock isActive'
  );
  if (!cart) return { items: [], totalAmount: 0 };

  const items = cart.items
    .filter((i) => i.product && i.product.isActive)
    .map((i) => ({
      product: i.product,
      quantity: i.quantity,
      subtotal: i.product.price * i.quantity,
    }));
  return {
    items,
    totalAmount: items.reduce((sum, i) => sum + i.subtotal, 0),
  };
}

async function addItem(userId, { productId, quantity }) {
  const product = await Product.findById(productId);
  if (!product || !product.isActive) throw ApiError.notFound('Product not found');
  if (product.stock < quantity) throw ApiError.badRequest(`Only ${product.stock} left in stock`);

  // Upsert keeps this a single round-trip and race-safe for the common case.
  const cart = await Cart.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { new: true, upsert: true }
  );
  const existing = cart.items.find((i) => String(i.product) === String(productId));
  if (existing) {
    existing.quantity = Math.min(existing.quantity + quantity, 99);
  } else {
    cart.items.push({ product: productId, quantity });
  }
  await cart.save();
  return getCart(userId);
}

async function updateItem(userId, productId, quantity) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw ApiError.notFound('Cart is empty');
  const item = cart.items.find((i) => String(i.product) === String(productId));
  if (!item) throw ApiError.notFound('Item not in cart');
  item.quantity = quantity;
  await cart.save();
  return getCart(userId);
}

async function removeItem(userId, productId) {
  await Cart.updateOne({ user: userId }, { $pull: { items: { product: productId } } });
  return getCart(userId);
}

async function clearCart(userId, session = undefined) {
  await Cart.updateOne({ user: userId }, { $set: { items: [] } }, session ? { session } : {});
}

module.exports = { getCart, addItem, updateItem, removeItem, clearCart };
