const { connect, clearDatabase, disconnect, createUserAndLogin, request, app } = require('./helpers');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clearDatabase);

const PRODUCT = {
  name: 'Test Keyboard',
  description: 'A very nice mechanical keyboard for testing.',
  price: 500000,
  category: 'electronics',
  stock: 10,
};

async function createProductAsAdmin() {
  const { accessToken } = await createUserAndLogin({ role: 'admin', email: 'admin@test.dev' });
  const res = await request(app)
    .post('/api/v1/products')
    .set('Authorization', `Bearer ${accessToken}`)
    .send(PRODUCT);
  return { adminToken: accessToken, product: res.body.data.product, res };
}

describe('product catalog', () => {
  it('admin can create a product', async () => {
    const { res } = await createProductAsAdmin();
    expect(res.status).toBe(201);
    expect(res.body.data.product.slug).toMatch(/^test-keyboard-/);
  });

  it('a normal user gets 403 on create', async () => {
    const { accessToken } = await createUserAndLogin();
    const res = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(PRODUCT);
    expect(res.status).toBe(403);
  });

  it('anonymous users can list and filter products', async () => {
    await createProductAsAdmin();
    const res = await request(app).get('/api/v1/products?category=electronics&maxPrice=600000');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.pagination.total).toBe(1);

    const miss = await request(app).get('/api/v1/products?category=furniture');
    expect(miss.body.data.items).toHaveLength(0);
  });

  it('soft-deleted products disappear from the catalog', async () => {
    const { adminToken, product } = await createProductAsAdmin();
    await request(app)
      .delete(`/api/v1/products/${product._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);
    const res = await request(app).get(`/api/v1/products/${product._id}`);
    expect(res.status).toBe(404);
  });

  it('rejects an invalid ObjectId with 400', async () => {
    const res = await request(app).get('/api/v1/products/not-an-id');
    expect(res.status).toBe(400);
  });
});
