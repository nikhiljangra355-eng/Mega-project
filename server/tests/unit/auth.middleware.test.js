const jwt = require('jsonwebtoken');
const { authenticate, authorize } = require('../../src/middlewares/auth');
const ApiError = require('../../src/utils/ApiError');

function run(middleware, req) {
  return new Promise((resolve) => middleware(req, {}, resolve));
}

describe('authenticate', () => {
  const secret = process.env.JWT_ACCESS_SECRET;

  it('attaches req.user for a valid Bearer token', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'admin' }, secret, { expiresIn: '5m' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const err = await run(authenticate, req);
    expect(err).toBeUndefined();
    expect(req.user).toEqual({ id: 'u1', role: 'admin' });
  });

  it('rejects a missing header', async () => {
    const err = await run(authenticate, { headers: {} });
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(401);
  });

  it('rejects an expired token', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'user' }, secret, { expiresIn: '-1s' });
    const err = await run(authenticate, { headers: { authorization: `Bearer ${token}` } });
    expect(err.statusCode).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'user' }, 'other-secret', { expiresIn: '5m' });
    const err = await run(authenticate, { headers: { authorization: `Bearer ${token}` } });
    expect(err.statusCode).toBe(401);
  });
});

describe('authorize', () => {
  it('allows a whitelisted role', async () => {
    const err = await run(authorize('admin'), { user: { id: 'u1', role: 'admin' } });
    expect(err).toBeUndefined();
  });

  it('returns 403 for a non-whitelisted role', async () => {
    const err = await run(authorize('admin'), { user: { id: 'u1', role: 'user' } });
    expect(err.statusCode).toBe(403);
  });

  it('returns 401 when authenticate never ran', async () => {
    const err = await run(authorize('admin'), {});
    expect(err.statusCode).toBe(401);
  });
});
