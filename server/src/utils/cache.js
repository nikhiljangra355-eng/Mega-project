const { getRedis } = require('../config/redis');
const logger = require('../config/logger');

/**
 * Cache-aside helper. On a miss (or when Redis is down) it computes the
 * value and best-effort stores it. Failures are logged, never thrown —
 * the cache must not become a point of failure.
 */
async function getOrSet(key, ttlSeconds, producer) {
  const redis = getRedis();
  if (redis) {
    try {
      const hit = await redis.get(key);
      if (hit !== null) return JSON.parse(hit);
    } catch (err) {
      logger.warn(`cache read failed for ${key}: ${err.message}`);
    }
  }
  const value = await producer();
  if (redis && value !== undefined) {
    try {
      await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (err) {
      logger.warn(`cache write failed for ${key}: ${err.message}`);
    }
  }
  return value;
}

/** Deletes all keys matching a pattern using SCAN (never KEYS — it blocks Redis). */
async function delPattern(pattern) {
  const redis = getRedis();
  if (!redis) return;
  try {
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = next;
      if (keys.length) await redis.del(...keys);
    } while (cursor !== '0');
  } catch (err) {
    logger.warn(`cache invalidation failed for ${pattern}: ${err.message}`);
  }
}

module.exports = { getOrSet, delPattern };
