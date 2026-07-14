const authService = require('../services/auth.service');
const tokenService = require('../services/token.service');
const catchAsync = require('../utils/catchAsync');
const env = require('../config/env');

const REFRESH_COOKIE = 'refreshToken';

/**
 * The refresh token is delivered as an httpOnly cookie (invisible to JS —
 * XSS cannot steal it) scoped to the auth path only. The access token is
 * returned in the body and kept in client memory.
 */
function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: tokenService.refreshTtlSeconds() * 1000,
  });
}

const register = catchAsync(async (req, res) => {
  const { user, tokens } = await authService.register(req.body);
  setRefreshCookie(res, tokens.refreshToken);
  res.status(201).json({ success: true, data: { user, accessToken: tokens.accessToken } });
});

const login = catchAsync(async (req, res) => {
  const { user, tokens } = await authService.login(req.body);
  setRefreshCookie(res, tokens.refreshToken);
  res.json({ success: true, data: { user, accessToken: tokens.accessToken } });
});

const refresh = catchAsync(async (req, res) => {
  // Cookie for browsers; body fallback for mobile/API clients.
  const token = req.cookies[REFRESH_COOKIE] || req.body.refreshToken;
  const { user, tokens } = await authService.refreshAuth(token);
  setRefreshCookie(res, tokens.refreshToken);
  res.json({ success: true, data: { user, accessToken: tokens.accessToken } });
});

const logout = catchAsync(async (req, res) => {
  await authService.logout(req.cookies[REFRESH_COOKIE] || req.body.refreshToken);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  res.json({ success: true, message: 'Logged out' });
});

module.exports = { register, login, refresh, logout };
