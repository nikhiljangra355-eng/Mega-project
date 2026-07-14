import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { formatPrice } from '../components/ProductCard.jsx';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/products/${id}`).then((res) => setProduct(res.data.data.product)).catch(() => setError('Product not found'));
    api.get(`/products/${id}/reviews`).then((res) => setReviews(res.data.data.items)).catch(() => {});
  }, [id]);

  async function addToCart() {
    setMessage('');
    setError('');
    if (!user) return navigate('/login');
    try {
      await api.post('/cart/items', { productId: id, quantity: Number(qty) });
      setMessage('Added to cart ✓');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add to cart');
    }
  }

  if (error && !product) return <p className="error">{error}</p>;
  if (!product) return <p className="muted">Loading…</p>;

  return (
    <div className="card" style={{ maxWidth: 640, margin: '0 auto' }}>
      <h2>{product.name}</h2>
      <span className="muted">{product.category} · {product.brand}</span>
      <p>{product.description}</p>
      <span className="price" style={{ fontSize: '1.3rem' }}>{formatPrice(product.price)}</span>
      <span className="muted">★ {product.ratingAvg || '—'} ({product.ratingCount} reviews)</span>

      {product.stock > 0 ? (
        <div className="row">
          <input
            type="number"
            min="1"
            max={product.stock}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            style={{ width: 80 }}
          />
          <button onClick={addToCart}>Add to cart</button>
        </div>
      ) : (
        <p className="error">Out of stock</p>
      )}
      {message && <p style={{ color: 'green' }}>{message}</p>}
      {error && <p className="error">{error}</p>}

      <h3>Reviews</h3>
      {reviews.length === 0 && <p className="muted">No reviews yet.</p>}
      {reviews.map((r) => (
        <div key={r._id} style={{ borderTop: '1px solid var(--border)', paddingTop: '0.5rem' }}>
          <strong>{'★'.repeat(r.rating)}</strong> <span className="muted">by {r.user?.name || 'anonymous'}</span>
          <p style={{ margin: '0.25rem 0' }}>{r.comment}</p>
        </div>
      ))}
    </div>
  );
}
