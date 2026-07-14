/**
 * Wraps an async route handler so rejected promises are forwarded to the
 * centralized error middleware instead of crashing the process.
 */
const catchAsync = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = catchAsync;
