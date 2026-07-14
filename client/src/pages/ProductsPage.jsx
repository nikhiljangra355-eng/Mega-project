import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/client';
import ProductCard from '../components/ProductCard.jsx';

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState(searchParams.get('q') || '');

  const page = Number(searchParams.get('page')) || 1;

  useEffect(() => {
    setError('');
    api
      .get('/products', { params: Object.fromEntries(searchParams) })
      .then((res) => setData(res.data.data))
      .catch(() => setError('Failed to load products'));
  }, [searchParams]);

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page'); // filter change resets pagination
    setSearchParams(next);
  }

  return (
    <>
      <div className="toolbar">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParam('q', q);
          }}
          className="row"
        >
          <input placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit">Search</button>
        </form>
        <select value={searchParams.get('sort') || ''} onChange={(e) => updateParam('sort', e.target.value)}>
          <option value="">Newest</option>
          <option value="price">Price: low → high</option>
          <option value="-price">Price: high → low</option>
          <option value="-ratingAvg">Top rated</option>
        </select>
        <input
          placeholder="Category (e.g. electronics)"
          defaultValue={searchParams.get('category') || ''}
          onBlur={(e) => updateParam('category', e.target.value)}
        />
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && (
        <>
          <div className="grid">
            {data.items.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
          {data.items.length === 0 && <p className="muted">No products match your filters.</p>}
          <div className="pagination">
            <button disabled={page <= 1} onClick={() => updateParam('page', String(page - 1))}>
              ← Prev
            </button>
            <span className="muted">
              Page {data.pagination.page} of {data.pagination.totalPages}
            </span>
            <button disabled={!data.pagination.hasNext} onClick={() => updateParam('page', String(page + 1))}>
              Next →
            </button>
          </div>
        </>
      )}
    </>
  );
}
