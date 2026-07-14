const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const compression = require('compression');
const morgan = require('morgan');
const mongoose = require('mongoose');

const env = require('./config/env');
const logger = require('./config/logger');
const { getRedis } = require('./config/redis');
const routes = require('./routes');
const rateLimiter = require('./middlewares/rateLimiter');
const { notFound, errorHandler } = require('./middlewares/error');

const app = express();

// Behind ALB/Nginx the client IP arrives via X-Forwarded-For.
app.set('trust proxy', 1);

// --- Security & parsing middleware (order matters) ---
app.use(helmet());
app.use(
  cors({
    origin: env.clientUrl,
    credentials: true, // allow the httpOnly refresh cookie
  })
);
app.use(express.json({ limit: '100kb' })); // bound body size — cheap DoS guard
app.use(cookieParser());
app.use(mongoSanitize()); // strips $/. keys → blocks NoSQL operator injection
app.use(compression());

if (env.nodeEnv !== 'test') {
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev', { stream: logger.stream }));
}

// Global limit; auth routes add their own stricter limiter.
app.use('/api', rateLimiter({ windowMs: 60_000, max: 300 }));

// --- Health checks (used by Docker HEALTHCHECK, ALB target group, k8s probes) ---
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    mongo: mongoose.connection.readyState === 1 ? 'up' : 'down',
    redis: getRedis() ? 'up' : 'down',
  });
});

// --- Versioned API ---
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
