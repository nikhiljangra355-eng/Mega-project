const { connect, clearDatabase, disconnect, createUserAndLogin, request, app } = require('./helpers');
const Product = require('../../src/models/product.model');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clearDatabase);

const ADDRESS = {
  line1: '221B Baker Street',
  city: 'London',
  state: 'LDN',
  postalCode: 'NW16XE',
  country: 'UK',
};

async function seedProduct(stock = 5) {
  return Product.create({
    name: 'Widget',
    slug: `widget-${Math.random().toString(36).slice(2, 8)}`,
    description: 'A widget used in integration tests.',
    price: 10000,
    category: 'widgets',
    stock,
  });
}

async function addToCart(token, productId, quantity) {
  return request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${token}`)
    .send({ productId: String(productId), quantity });
}

describe('checkout flow', () => {
  it('places an order, snapshots prices, decrements stock, clears the cart', async () => {
    const { accessToken } = await createUserAndLogin();
    const product = await seedProduct(5);

    await addToCart(accessToken, product._id, 2).expect(201);

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ shippingAddress: ADDRESS });

    expect(res.status).toBe(201);
    const order = res.body.data.order;
    expect(order.totalAmount).toBe(20000);
    expect(order.items[0].name).toBe('Widget'); // snapshot
    expect(order.status).toBe('pending');

    const updated = await Product.findById(product._id);
    expect(updated.stock).toBe(3);

    const cart = await request(app).get('/api/v1/cart').set('Authorization', `Bearer ${accessToken}`);
    expect(cart.body.data.cart.items).toHaveLength(0);
  });

  it('refuses to oversell — conditional decrement blocks insufficient stock', async () => {
    const { accessToken } = await createUserAndLogin();
    const product = await seedProduct(1);

    await addToCart(accessToken, product._id, 1).expect(201);
    // Simulate a concurrent purchase draining stock after the cart was filled.
    await Product.updateOne({ _id: product._id }, { $set: { stock: 0 } });

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ shippingAddress: ADDRESS });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/insufficient stock/i);
  });

  it('cancelling a pending order restores stock', async () => {
    const { accessToken } = await createUserAndLogin();
    const product = await seedProduct(5);
    await addToCart(accessToken, product._id, 2);
    const placed = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ shippingAddress: ADDRESS });

    await request(app)
      .post(`/api/v1/orders/${placed.body.data.order._id}/cancel`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const updated = await Product.findById(product._id);
    expect(updated.stock).toBe(5);
  });

  it("a user cannot read another user's order (IDOR guard)", async () => {
    const owner = await createUserAndLogin({ email: 'owner@test.dev' });
    const product = await seedProduct(5);
    await addToCart(owner.accessToken, product._id, 1);
    const placed = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ shippingAddress: ADDRESS });

    const intruder = await createUserAndLogin({ email: 'intruder@test.dev' });
    const res = await request(app)
      .get(`/api/v1/orders/${placed.body.data.order._id}`)
      .set('Authorization', `Bearer ${intruder.accessToken}`);
    expect(res.status).toBe(403);
  });

  it('admin can advance status through the legal state machine only', async () => {
    const { accessToken } = await createUserAndLogin();
    const admin = await createUserAndLogin({ role: 'admin', email: 'admin@test.dev' });
    const product = await seedProduct(5);
    await addToCart(accessToken, product._id, 1);
    const placed = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ shippingAddress: ADDRESS });
    const id = placed.body.data.order._id;

    // pending → shipped is illegal (must pass through paid)
    await request(app)
      .patch(`/api/v1/orders/${id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'shipped' })
      .expect(400);

    await request(app)
      .patch(`/api/v1/orders/${id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'paid' })
      .expect(200);
  });
});
