const { connect, clearDatabase, disconnect, request, app } = require('./helpers');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clearDatabase);

const CREDS = { name: 'Alice', email: 'alice@test.dev', password: 'Passw0rd123' };

describe('POST /api/v1/auth/register', () => {
  it('creates a user and returns tokens', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(CREDS);
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('alice@test.dev');
    expect(res.body.data.user.password).toBeUndefined(); // never leaked
    expect(res.body.data.accessToken).toBeDefined();
    // refresh token arrives as an httpOnly cookie
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it('rejects a duplicate email with 409', async () => {
    await request(app).post('/api/v1/auth/register').send(CREDS);
    const res = await request(app).post('/api/v1/auth/register').send(CREDS);
    expect(res.status).toBe(409);
  });

  it('rejects a weak password with validation details', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...CREDS, password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThan(0);
  });
});

describe('POST /api/v1/auth/login', () => {
  beforeEach(() => request(app).post('/api/v1/auth/register').send(CREDS));

  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: CREDS.email, password: CREDS.password });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
  });

  it('returns the same 401 for wrong password and unknown email (no enumeration)', async () => {
    const wrongPass = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: CREDS.email, password: 'WrongPass1' });
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@test.dev', password: 'WrongPass1' });
    expect(wrongPass.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPass.body.message).toBe(unknown.body.message);
  });
});

describe('token refresh flow', () => {
  it('rotates the refresh token and returns a new access token', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(CREDS);
    const cookie = reg.headers['set-cookie'];

    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie).send({});
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    const newCookie = res.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(newCookie).toBeDefined();
  });

  it('rejects refresh without a token', async () => {
    const res = await request(app).post('/api/v1/auth/refresh').send({});
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/users/me', () => {
  it('returns the profile with a valid access token', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(CREDS);
    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(CREDS.email);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/v1/users/me');
    expect(res.status).toBe(401);
  });
});
