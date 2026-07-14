const router = require('express').Router();
const controller = require('../controllers/order.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const schema = require('../validators/order.validation');

router.use(authenticate);

router.post('/', validate(schema.place), controller.place);
router.get('/', controller.listMine);

// Admin routes must come before '/:id' so 'admin' isn't parsed as an ObjectId.
router.get('/admin/all', authorize('admin'), validate(schema.listAll), controller.listAll);
router.patch('/:id/status', authorize('admin'), validate(schema.updateStatus), controller.updateStatus);

router.get('/:id', validate(schema.get), controller.get);
router.post('/:id/cancel', validate(schema.get), controller.cancel);

module.exports = router;
