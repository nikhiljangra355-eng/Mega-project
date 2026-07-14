const jwt = require('jsonwebtoken');
const tokenService = require('../../src/services/token.service');
const ApiError = require('../../src/utils/ApiError');

// Redis is intentionally not initialized here — exercises the graceful
// degradation path (stateless verification only).
const user = { _id: '64b7a1f2c3d4e5f6a7b8c9d0', role: 'user' };

describe('token.service', () => {
  it('issues an access + refresh token pair', async () => {
    const tokens = await tokenService.generateAuthTokens(user);
    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).toBeDefined();

    const access = jwt.decode(tokens.accessToken);
    expect(access.sub).toBe(String(user._id));
    expect(access.role).toBe('user');

    const refresh = jwt.decode(tokens.refreshToken);
    expect(refresh.jti).toBeDefined(); // unique id enables server-side revocation
  });

  it('verifies a valid refresh token', async () => {
    const { refreshToken } = await tokenService.generateAuthTokens(user);
    const payload = await tokenService.verifyRefreshToken(refreshToken);
    expect(payload.sub).toBe(String(user._id));
  });

  it('rejects a refresh token signed with the wrong secret', async () => {
    const forged = jwt.sign({ sub: user._id, jti: 'x' }, 'wrong-secret', { expiresIn: '7d' });
    await expect(tokenService.verifyRefreshToken(forged)).rejects.toThrow(ApiError);
  });

  it('rejects an access token used as a refresh token', async () => {
    const { accessToken } = await tokenService.generateAuthTokens(user);
    await expect(tokenService.verifyRefreshToken(accessToken)).rejects.toThrow(ApiError);
  });

  it('parses refresh TTL strings', () => {
    expect(tokenService.refreshTtlSeconds()).toBe(7 * 24 * 3600);
  });
});
