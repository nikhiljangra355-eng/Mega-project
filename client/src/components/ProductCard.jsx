import { Link } from 'react-router-dom';

export const formatPrice = (paise) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);

export default function ProductCard({ product }) {
  return (
    <div className="card">
      <h3>
        <Link to={`/products/${product._id}`}>{product.name}</Link>
      </h3>
      <span className="muted">{product.category} · {product.brand}</span>
      <span className="price">{formatPrice(product.price)}</span>
      <span className="muted">
        ★ {product.ratingAvg || '—'} ({product.ratingCount}) · {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
      </span>
    </div>
  );
}
