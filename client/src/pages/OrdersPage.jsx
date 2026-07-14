import { useEffect, useState } from 'react';
import api from '../api/client';
import { formatPrice } from '../components/ProductCard.jsx';

export default function OrdersPage() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');

  const load = () =>
    api.get('/orders').then((res) => setOrders(res.data.data.items)).catch(() => setError('Failed to load orders'));

  useEffect(() => {
    load();
  }, []);

  async function cancel(id) {
    try {
      await api.post(`/orders/${id}/cancel`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not cancel order');
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!orders) return <p className="muted">Loading…</p>;
  if (orders.length === 0) return <p className="muted">No orders yet.</p>;

  return (
    <>
      <h2>Your orders</h2>
      <table>
        <thead>
          <tr><th>Placed</th><th>Items</th><th>Total</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o._id}>
              <td>{new Date(o.createdAt).toLocaleDateString()}</td>
              <td>{o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</td>
              <td>{formatPrice(o.totalAmount)}</td>
              <td><span className={`badge ${o.status}`}>{o.status}</span></td>
              <td>
                {o.status === 'pending' && (
                  <button className="btn-danger" onClick={() => cancel(o._id)}>Cancel</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
