const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');
const { getRedis } = require('../config/redis');
const ApiError = require('../utils/ApiError');

/**
 * Token strategy:
 *  - Access token: short-lived (15m), stateless, verified on every request.
 *  - Refresh token: long-lived (7d), carries a unique `jti` that is stored in
 *    Redis (an allowlist). Refresh tokens are ROTATED on every use: the old
 *    jti is deleted and a new one issued, so a stolen refresh token stops
 *    working as soon as either party uses it. Logout / "logout everywhere"
 *    revoke jtis server-side — something pure stateless JWTs cannot do.
 */

function refreshTtlSeconds() {
  const m = /^(\d+)([smhd])$/.exec(env.jwt.refreshExpiresIn);
  if (!m) return 7 * 24 * 3600;
  const mult = { s: 1, m: 60, h: 3600, d: 86400 }[m[2]];
  return parseInt(m[1], 10) * mult;
}

function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id || user.id), role: user.role }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });
}

async function signRefreshToken(user) {
  const jti = crypto.randomUUID();
  const token = jwt.sign({ sub: String(user._id || user.id), jti }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpiresIn,
  });
  const redis = getRedis();
  if (redis) {
    await redis.set(`refresh:${user._id || user.id}:${jti}`, '1', 'EX', refreshTtlSeconds());
  }
  return token;
}

async function generateAuthTokens(user) {
  return {
    accessToken: signAccessToken(user),
    refreshToken: await signRefreshToken(user),
  };
}

/** Verifies signature + expiry, then checks the jti allowlist when Redis is up. */
async function verifyRefreshToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.jwt.refreshSecret);
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }
  const redis = getRedis();
  if (redis) {
    const exists = await redis.exists(`refresh:${payload.sub}:${payload.jti}`);
    if (!exists) throw ApiError.unauthorized('Refresh token has been revoked');
  }
  return payload;
}

async function revokeRefreshToken(userId, jti) {
  const redis = getRedis();
  if (redis) await redis.del(`refresh:${userId}:${jti}`);
}

async function revokeAllRefreshTokens(userId) {
  const redis = getRedis();
  if (!redis) return;
  let cursor = '0';
  do {
    // SCAN, never KEYS: KEYS is O(N) over the whole keyspace and blocks Redis.
    const [next, keys] = await redis.scan(cursor, 'MATCH', `refresh:${userId}:*`, 'COUNT', 100);
    cursor = next;
    if (keys.length) await redis.del(...keys);
  } while (cursor !== '0');
}

module.exports = {
  generateAuthTokens,
  verifyRefreshToken,
  revokeRefreshToken,
  revokeAllRefreshTokens,
  refreshTtlSeconds,
};
