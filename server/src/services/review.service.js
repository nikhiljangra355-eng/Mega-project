const Review = require('../models/review.model');
const Order = require('../models/order.model');
const Product = require('../models/product.model');
const ApiError = require('../utils/ApiError');
const { parsePagination, paginatedResponse } = require('../utils/pagination');
const { invalidateProductCache } = require('./product.service');

async function createReview(userId, productId, { rating, comment }) {
  const product = await Product.findById(productId);
  if (!product || !product.isActive) throw ApiError.notFound('Product not found');

  // Verified-purchase gate: only buyers with a delivered order may review.
  const hasPurchased = await Order.exists({
    user: userId,
    status: 'delivered',
    'items.product': productId,
  });
  if (!hasPurchased) {
    throw ApiError.forbidden('You can only review products from delivered orders');
  }

  let review;
  try {
    review = await Review.create({ user: userId, product: productId, rating, comment });
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('You have already reviewed this product');
    throw err;
  }
  await Review.recalculateProductRating(productId);
  await invalidateProductCache(productId);
  return review;
}

async function listReviews(productId, query) {
  const { page, limit, skip } = parsePagination(query);
  const [items, total] = await Promise.all([
    Review.find({ product: productId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name')
      .lean(),
    Review.countDocuments({ product: productId }),
  ]);
  return paginatedResponse(items, total, { page, limit });
}

async function deleteReview(reviewId, requester) {
  const review = await Review.findById(reviewId);
  if (!review) throw ApiError.notFound('Review not found');
  if (String(review.user) !== requester.id && requester.role !== 'admin') {
    throw ApiError.forbidden();
  }
  await review.deleteOne();
  await Review.recalculateProductRating(review.product);
  await invalidateProductCache(review.product);
}

module.exports = { createReview, listReviews, deleteReview };
