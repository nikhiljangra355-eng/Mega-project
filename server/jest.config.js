module.exports = {
  testEnvironment: 'node',
  testTimeout: 30000,
  collectCoverageFrom: ['src/**/*.js', '!src/index.js'],
  setupFiles: ['<rootDir>/tests/setup-env.js'],
};
