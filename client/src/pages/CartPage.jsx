import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { formatPrice } from '../components/ProductCard.jsx';

export default function CartPage() {
  const [cart, setCart] = useState(null);
  const [error, setError] = useState('');

  const load = () =>
    api.get('/cart').then((res) => setCart(res.data.data.cart)).catch(() => setError('Failed to load cart'));

  useEffect(() => {
    load();
  }, []);

  async function setQuantity(productId, quantity) {
    const res = await api.patch(`/cart/items/${productId}`, { quantity });
    setCart(res.data.data.cart);
  }

  async function remove(productId) {
    const res = await api.delete(`/cart/items/${productId}`);
    setCart(res.data.data.cart);
  }

  if (error) return <p className="error">{error}</p>;
  if (!cart) return <p className="muted">Loading…</p>;
  if (cart.items.length === 0)
    return (
      <p className="muted">
        Your cart is empty. <Link to="/">Browse products</Link>
      </p>
    );

  return (
    <>
      <h2>Your cart</h2>
      <table>
        <thead>
          <tr><th>Product</th><th>Price</th><th>Qty</th><th>Subtotal</th><th /></tr>
        </thead>
        <tbody>
          {cart.items.map(({ product, quantity, subtotal }) => (
            <tr key={product._id}>
              <td><Link to={`/products/${product._id}`}>{product.name}</Link></td>
              <td>{formatPrice(product.price)}</td>
              <td>
                <input
                  type="number"
                  min="1"
                  max={product.stock}
                  value={quantity}
                  style={{ width: 70 }}
                  onChange={(e) => setQuantity(product._id, Number(e.target.value))}
                />
              </td>
              <td>{formatPrice(subtotal)}</td>
              <td><button className="btn-danger" onClick={() => remove(product._id)}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ marginTop: '1rem' }}>
        <strong>Total: {formatPrice(cart.totalAmount)}</strong>
        <span className="spacer" />
        <Link to="/checkout" className="btn">Proceed to checkout</Link>
      </div>
    </>
  );
}
