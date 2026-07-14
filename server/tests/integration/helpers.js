const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../../src/app');
const User = require('../../src/models/user.model');

async function connect() {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
}

async function clearDatabase() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

async function disconnect() {
  await mongoose.disconnect();
}

/** Registers (or directly creates) a user and returns { user, accessToken, agent }. */
async function createUserAndLogin({ role = 'user', email = `u${Date.now()}@test.dev` } = {}) {
  await User.create({ name: 'Test User', email, password: 'Passw0rd123', role });
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: 'Passw0rd123' });
  return { user: res.body.data.user, accessToken: res.body.data.accessToken, res };
}

module.exports = { connect, clearDatabase, disconnect, createUserAndLogin, request, app };
