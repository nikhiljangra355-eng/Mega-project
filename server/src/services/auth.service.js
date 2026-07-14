const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const tokenService = require('./token.service');

async function register({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('An account with this email already exists');
  const user = await User.create({ name, email, password });
  const tokens = await tokenService.generateAuthTokens(user);
  return { user, tokens };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  // Same error for "no such user" and "wrong password" — prevents user enumeration.
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Incorrect email or password');
  }
  const tokens = await tokenService.generateAuthTokens(user);
  return { user, tokens };
}

/** Rotates the refresh token: verify -> revoke old jti -> issue new pair. */
async function refreshAuth(refreshToken) {
  const payload = await tokenService.verifyRefreshToken(refreshToken);
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('User no longer exists');
  await tokenService.revokeRefreshToken(payload.sub, payload.jti);
  const tokens = await tokenService.generateAuthTokens(user);
  return { user, tokens };
}

async function logout(refreshToken) {
  if (!refreshToken) return;
  try {
    const payload = await tokenService.verifyRefreshToken(refreshToken);
    await tokenService.revokeRefreshToken(payload.sub, payload.jti);
  } catch (err) {
    // Already invalid/revoked — logout is idempotent.
  }
}

module.exports = { register, login, refreshAuth, logout };
