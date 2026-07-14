const { getRedis } = require('../config/redis');

// In-memory fallback (per process) used when Redis is unavailable.
const memoryBuckets = new Map();

function memoryHit(key, windowMs) {
  const now = Date.now();
  const bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return 1;
  }
  bucket.count += 1;
  return bucket.count;
}

// Periodically drop expired in-memory buckets so the Map can't grow unbounded.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of memoryBuckets) {
    if (bucket.resetAt <= now) memoryBuckets.delete(key);
  }
}, 60_000).unref();

/**
 * Fixed-window rate limiter. Uses Redis INCR+EXPIRE so the limit is shared
 * across all API instances behind a load balancer; falls back to a
 * per-process memory counter when Redis is down.
 */
function rateLimiter({ windowMs = 60_000, max = 100, keyPrefix = 'rl' } = {}) {
  return async (req, res, next) => {
    const key = `${keyPrefix}:${req.ip}`;
    let count;
    const redis = getRedis();
    if (redis) {
      try {
        count = await redis.incr(key);
        if (count === 1) await redis.pexpire(key, windowMs);
      } catch (err) {
        count = memoryHit(key, windowMs);
      }
    } else {
      count = memoryHit(key, windowMs);
    }
    res.set('X-RateLimit-Limit', String(max));
    res.set('X-RateLimit-Remaining', String(Math.max(max - count, 0)));
    if (count > max) {
      return res.status(429).json({ success: false, message: 'Too many requests, please try again later' });
    }
    return next();
  };
}

module.exports = rateLimiter;
