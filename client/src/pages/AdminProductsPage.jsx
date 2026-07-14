import { useEffect, useState } from 'react';
import api from '../api/client';
import { formatPrice } from '../components/ProductCard.jsx';

const EMPTY = { name: '', description: '', price: '', category: '', brand: '', stock: '' };

export default function AdminProductsPage() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');

  const load = () =>
    api.get('/products', { params: { limit: 100 } }).then((res) => setProducts(res.data.data.items));

  useEffect(() => {
    load();
  }, []);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/products', {
        ...form,
        price: Number(form.price),
        stock: Number(form.stock),
        brand: form.brand || undefined,
      });
      setForm(EMPTY);
      load();
    } catch (err) {
      const data = err.response?.data;
      setError(data?.details?.join('; ') || data?.message || 'Failed to create product');
    }
  }

  async function remove(id) {
    await api.delete(`/products/${id}`);
    load();
  }

  return (
    <>
      <h2>Admin · Products</h2>
      <form className="form" style={{ margin: '1rem 0', maxWidth: 640 }} onSubmit={handleSubmit}>
        <h3>New product</h3>
        <input placeholder="Name" value={form.name} onChange={update('name')} required />
        <textarea placeholder="Description (min 10 chars)" value={form.description} onChange={update('description')} required rows={3} />
        <div className="row">
          <input placeholder="Price (in paise)" type="number" value={form.price} onChange={update('price')} required />
          <input placeholder="Stock" type="number" value={form.stock} onChange={update('stock')} required />
        </div>
        <div className="row">
          <input placeholder="Category" value={form.category} onChange={update('category')} required />
          <input placeholder="Brand (optional)" value={form.brand} onChange={update('brand')} />
        </div>
        {error && <p className="error">{error}</p>}
        <button type="submit">Create</button>
      </form>

      <table>
        <thead>
          <tr><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th /></tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p._id}>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td>{formatPrice(p.price)}</td>
              <td>{p.stock}</td>
              <td><button className="btn-danger" onClick={() => remove(p._id)}>Delete</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
