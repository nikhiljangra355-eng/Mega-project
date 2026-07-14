const router = require('express').Router();
const productController = require('../controllers/product.controller');
const reviewController = require('../controllers/review.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const productSchema = require('../validators/product.validation');
const reviewSchema = require('../validators/review.validation');

// Public catalog
router.get('/', validate(productSchema.list), productController.list);
router.get('/:id', validate(productSchema.get), productController.get);

// Reviews nested under products
router.get('/:productId/reviews', validate(reviewSchema.list), reviewController.list);
router.post(
  '/:productId/reviews',
  authenticate,
  validate(reviewSchema.create),
  reviewController.create
);

// Admin-only catalog management
router.post('/', authenticate, authorize('admin'), validate(productSchema.create), productController.create);
router.patch('/:id', authenticate, authorize('admin'), validate(productSchema.update), productController.update);
router.delete('/:id', authenticate, authorize('admin'), validate(productSchema.remove), productController.remove);

module.exports = router;
