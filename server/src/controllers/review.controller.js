const reviewService = require('../services/review.service');
const catchAsync = require('../utils/catchAsync');

const create = catchAsync(async (req, res) => {
  const review = await reviewService.createReview(req.user.id, req.params.productId, req.body);
  res.status(201).json({ success: true, data: { review } });
});

const list = catchAsync(async (req, res) => {
  const result = await reviewService.listReviews(req.params.productId, req.query);
  res.json({ success: true, data: result });
});

const remove = catchAsync(async (req, res) => {
  await reviewService.deleteReview(req.params.id, req.user);
  res.status(204).send();
});

module.exports = { create, list, remove };
