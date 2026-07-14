const router = require('express').Router();
const controller = require('../controllers/cart.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const schema = require('../validators/cart.validation');

router.use(authenticate);

router.get('/', controller.get);
router.post('/items', validate(schema.addItem), controller.addItem);
router.patch('/items/:productId', validate(schema.updateItem), controller.updateItem);
router.delete('/items/:productId', validate(schema.removeItem), controller.removeItem);

module.exports = router;
