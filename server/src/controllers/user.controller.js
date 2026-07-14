const User = require('../models/user.model');
const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');
const tokenService = require('../services/token.service');

const getMe = catchAsync(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw ApiError.notFound('User not found');
  res.json({ success: true, data: { user } });
});

const updateMe = catchAsync(async (req, res) => {
  const user = await User.findById(req.user.id).select('+password');
  if (!user) throw ApiError.notFound('User not found');
  if (req.body.name) user.name = req.body.name;
  if (req.body.password) {
    user.password = req.body.password; // re-hashed by the pre-save hook
    // Password change invalidates every existing session.
    await tokenService.revokeAllRefreshTokens(req.user.id);
  }
  await user.save();
  res.json({ success: true, data: { user } });
});

module.exports = { getMe, updateMe };
