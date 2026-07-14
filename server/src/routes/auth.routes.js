const router = require('express').Router();
const controller = require('../controllers/auth.controller');
const validate = require('../middlewares/validate');
const schema = require('../validators/auth.validation');
const rateLimiter = require('../middlewares/rateLimiter');

// Auth endpoints get a much stricter limit — they are the brute-force target.
const authLimiter = rateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'rl:auth' });

router.post('/register', authLimiter, validate(schema.register), controller.register);
router.post('/login', authLimiter, validate(schema.login), controller.login);
router.post('/refresh', validate(schema.refresh), controller.refresh);
router.post('/logout', controller.logout);

module.exports = router;
