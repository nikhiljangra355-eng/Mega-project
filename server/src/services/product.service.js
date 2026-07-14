const crypto = require('crypto');
const Product = require('../models/product.model');
const ApiError = require('../utils/ApiError');
const { parsePagination, parseSort, paginatedResponse } = require('../utils/pagination');
const cache = require('../utils/cache');

const LIST_TTL = 60; // seconds — product lists tolerate 1 min of staleness
const DETAIL_TTL = 300;
const SORTABLE = ['price', 'createdAt', 'ratingAvg', 'name'];

function slugify(name) {
  return `${name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${crypto
    .randomBytes(3)
    .toString('hex')}`;
}

function buildFilter(query) {
  const filter = { isActive: true };
  if (query.category) filter.category = String(query.category).toLowerCase();
  if (query.brand) filter.brand = String(query.brand).toLowerCase();
  if (query.minPrice || query.maxPrice) {
    filter.price = {};
    if (query.minPrice) filter.price.$gte = Number(query.minPrice);
    if (query.maxPrice) filter.price.$lte = Number(query.maxPrice);
  }
  if (query.q) filter.$text = { $search: String(query.q) };
  return filter;
}

async function listProducts(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = buildFilter(query);
  const sort = parseSort(query.sort, SORTABLE);

  // Cache key derives from the full normalized query — different filters
  // never collide. Hashed to keep keys short.
  const keyHash = crypto
    .createHash('sha1')
    .update(JSON.stringify({ filter, sort, page, limit }))
    .digest('hex');

  return cache.getOrSet(`products:list:${keyHash}`, LIST_TTL, async () => {
    const [items, total] = await Promise.all([
      Product.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    return paginatedResponse(items, total, { page, limit });
  });
}

async function getProduct(id) {
  const product = await cache.getOrSet(`products:detail:${id}`, DETAIL_TTL, () =>
    Product.findById(id).lean()
  );
  if (!product || !product.isActive) throw ApiError.notFound('Product not found');
  return product;
}

async function invalidateProductCache(id) {
  await cache.delPattern('products:list:*');
  if (id) await cache.delPattern(`products:detail:${id}`);
}

async function createProduct(data, userId) {
  const product = await Product.create({ ...data, slug: slugify(data.name), createdBy: userId });
  await invalidateProductCache();
  return product;
}

async function updateProduct(id, data) {
  const product = await Product.findByIdAndUpdate(id, data, { new: true, runValidators: true });
  if (!product) throw ApiError.notFound('Product not found');
  await invalidateProductCache(id);
  return product;
}

/** Soft delete — orders keep valid references and the product can be restored. */
async function deleteProduct(id) {
  const product = await Product.findByIdAndUpdate(id, { isActive: false }, { new: true });
  if (!product) throw ApiError.notFound('Product not found');
  await invalidateProductCache(id);
}

module.exports = {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  invalidateProductCache,
  buildFilter,
};
