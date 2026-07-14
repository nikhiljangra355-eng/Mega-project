const router = require('express').Router();
const controller = require('../controllers/review.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const schema = require('../validators/review.validation');

// Creation/listing are nested under /products/:productId/reviews.
// Deletion targets the review directly: DELETE /api/v1/reviews/:id
router.delete('/:id', authenticate, validate(schema.remove), controller.remove);

module.exports = router;
