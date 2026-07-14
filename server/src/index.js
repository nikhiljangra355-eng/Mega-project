const env = require('./config/env');
const logger = require('./config/logger');
const { connectDB, disconnectDB } = require('./config/db');
const { initRedis, closeRedis } = require('./config/redis');

initRedis();
const app = require('./app');

let server;

async function start() {
  await connectDB();
  server = app.listen(env.port, () => {
    logger.info(`API listening on port ${env.port} (${env.nodeEnv})`);
  });
}

/**
 * Graceful shutdown: stop accepting new connections, let in-flight requests
 * finish, then close DB/Redis. Critical for zero-downtime deploys — the
 * orchestrator (ECS/k8s) sends SIGTERM before killing the container.
 */
async function shutdown(signal) {
  logger.info(`${signal} received — shutting down gracefully`);
  const forceExit = setTimeout(() => {
    logger.error('Forced shutdown after 10s');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  if (server) await new Promise((resolve) => server.close(resolve));
  await Promise.allSettled([disconnectDB(), closeRedis()]);
  process.exit(0);
}

['SIGTERM', 'SIGINT'].forEach((sig) => process.on(sig, () => shutdown(sig)));

process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled rejection: ${err.stack || err}`);
  shutdown('unhandledRejection');
});

start().catch((err) => {
  logger.error(`Failed to start: ${err.message}`);
  process.exit(1);
});
