import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

const EMPTY = { line1: '', city: '', state: '', postalCode: '', country: '' };

export default function CheckoutPage() {
  const navigate = useNavigate();
  const [address, setAddress] = useState(EMPTY);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (key) => (e) => setAddress({ ...address, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/orders', { shippingAddress: address, paymentMethod });
      navigate('/orders');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not place order');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <h2>Checkout</h2>
      {['line1', 'city', 'state', 'postalCode', 'country'].map((field) => (
        <div key={field}>
          <label htmlFor={field}>{field === 'line1' ? 'Address line' : field}</label>
          <input id={field} value={address[field]} onChange={update(field)} required />
        </div>
      ))}
      <div>
        <label htmlFor="payment">Payment method</label>
        <select id="payment" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
          <option value="cod">Cash on delivery</option>
          <option value="card">Card</option>
          <option value="upi">UPI</option>
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Placing order…' : 'Place order'}</button>
    </form>
  );
}
