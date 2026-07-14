const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

// One review per user per product, enforced at the DB level (an application
// check alone would race under concurrent requests).
reviewSchema.index({ product: 1, user: 1 }, { unique: true });

/**
 * Recomputes the product's denormalized rating aggregate. Ratings are
 * denormalized onto Product so listing pages never need a $lookup/aggregation.
 */
reviewSchema.statics.recalculateProductRating = async function recalc(productId) {
  const [stats] = await this.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)) } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await mongoose.model('Product').updateOne(
    { _id: productId },
    { ratingAvg: stats ? Math.round(stats.avg * 10) / 10 : 0, ratingCount: stats ? stats.count : 0 }
  );
};

module.exports = mongoose.model('Review', reviewSchema);
