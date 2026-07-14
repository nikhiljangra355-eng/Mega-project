const Redis = require('ioredis');
const env = require('./env');
const logger = require('./logger');

let client = null;
let available = false;

/**
 * Redis is treated as an optional dependency: caching, rate limiting and
 * refresh-token revocation degrade gracefully when it is unreachable, so a
 * Redis outage never takes the API down (availability > strict consistency
 * for these concerns).
 */
function initRedis() {
  if (!env.redisUrl) {
    logger.warn('REDIS_URL not set — caching and token revocation are disabled');
    return null;
  }
  client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: 1,
    retryStrategy: (times) => Math.min(times * 500, 5000),
    lazyConnect: false,
  });
  client.on('ready', () => {
    available = true;
    logger.info('Redis connected');
  });
  client.on('error', (err) => {
    if (available) logger.error(`Redis error: ${err.message}`);
    available = false;
  });
  return client;
}

/** Returns the client only when the connection is healthy, else null. */
function getRedis() {
  return available ? client : null;
}

async function closeRedis() {
  if (client) {
    await client.quit().catch(() => client.disconnect());
    client = null;
    available = false;
  }
}

module.exports = { initRedis, getRedis, closeRedis };
