import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(form.name, form.email, form.password);
      navigate('/');
    } catch (err) {
      const data = err.response?.data;
      setError(data?.details?.join('; ') || data?.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <h2>Create account</h2>
      <div>
        <label htmlFor="name">Name</label>
        <input id="name" value={form.name} onChange={update('name')} required minLength={2} />
      </div>
      <div>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={form.email} onChange={update('email')} required />
      </div>
      <div>
        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={form.password} onChange={update('password')} required minLength={8} />
        <span className="muted">Min 8 chars, at least one letter and one digit.</span>
      </div>
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Sign up'}</button>
      <p className="muted">
        Already registered? <Link to="/login">Log in</Link>
      </p>
    </form>
  );
}
