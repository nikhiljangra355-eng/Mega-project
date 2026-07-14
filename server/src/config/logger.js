const winston = require('winston');
const env = require('./env');

const logger = winston.createLogger({
  level: env.nodeEnv === 'production' ? 'info' : 'debug',
  format:
    env.nodeEnv === 'production'
      ? winston.format.combine(winston.format.timestamp(), winston.format.json())
      : winston.format.combine(
          winston.format.colorize(),
          winston.format.timestamp({ format: 'HH:mm:ss' }),
          winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const rest = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
            return `${timestamp} ${level}: ${message}${rest}`;
          })
        ),
  transports: [new winston.transports.Console()],
  silent: env.nodeEnv === 'test',
});

// Stream adapter so morgan HTTP logs flow through winston.
logger.stream = { write: (message) => logger.http ? logger.http(message.trim()) : logger.info(message.trim()) };

module.exports = logger;
