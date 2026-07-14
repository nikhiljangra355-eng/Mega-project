const router = require('express').Router();
const Joi = require('joi');
const controller = require('../controllers/user.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { password } = require('../validators/auth.validation');

router.use(authenticate);

router.get('/me', controller.getMe);
router.patch(
  '/me',
  validate({
    body: Joi.object({
      name: Joi.string().trim().min(2).max(80),
      password,
    }).min(1),
  }),
  controller.updateMe
);

module.exports = router;
