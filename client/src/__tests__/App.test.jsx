import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import api from '../api/client';

vi.mock('../api/client', () => {
  const api = {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  };
  return { default: api, setAccessToken: vi.fn(), getAccessToken: vi.fn() };
});

function renderApp(route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.post.mockRejectedValue(new Error('no session')); // session restore fails → logged out
  });

  it('renders the product catalog on /', async () => {
    api.get.mockResolvedValue({
      data: {
        data: {
          items: [
            {
              _id: 'p1',
              name: 'Test Keyboard',
              category: 'electronics',
              brand: 'acme',
              price: 500000,
              ratingAvg: 4.5,
              ratingCount: 3,
              stock: 7,
            },
          ],
          pagination: { page: 1, totalPages: 1, hasNext: false },
        },
      },
    });

    renderApp('/');
    expect(await screen.findByText('Test Keyboard')).toBeInTheDocument();
    expect(screen.getByText(/in stock/)).toBeInTheDocument();
  });

  it('shows login/signup links when logged out', async () => {
    api.get.mockResolvedValue({
      data: { data: { items: [], pagination: { page: 1, totalPages: 1, hasNext: false } } },
    });
    renderApp('/');
    expect(await screen.findByText('Login')).toBeInTheDocument();
    expect(screen.getByText('Sign up')).toBeInTheDocument();
  });

  it('redirects a logged-out user away from /orders', async () => {
    api.get.mockResolvedValue({
      data: { data: { items: [], pagination: { page: 1, totalPages: 1, hasNext: false } } },
    });
    renderApp('/orders');
    // bounced to /login by ProtectedRoute
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
