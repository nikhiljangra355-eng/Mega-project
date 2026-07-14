const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: { type: String, required: true, maxlength: 5000 },
    // Price stored in the smallest currency unit (paise/cents) to avoid
    // floating-point rounding errors in money math.
    price: { type: Number, required: true, min: 0 },
    category: { type: String, required: true, lowercase: true, index: true },
    brand: { type: String, default: 'generic', lowercase: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
    images: [{ type: String }],
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Text index powers `?q=` full-text search; weights favour name matches.
productSchema.index({ name: 'text', description: 'text' }, { weights: { name: 5, description: 1 } });
// Compound index for the most common browse query: category filter + price sort.
productSchema.index({ category: 1, price: 1 });
productSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Product', productSchema);
