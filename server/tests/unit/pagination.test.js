const { parsePagination, parseSort, paginatedResponse } = require('../../src/utils/pagination');

describe('parsePagination', () => {
  it('applies sane defaults', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 12, skip: 0 });
  });

  it('computes skip from page and limit', () => {
    expect(parsePagination({ page: '3', limit: '10' })).toEqual({ page: 3, limit: 10, skip: 20 });
  });

  it('caps limit at 100 and floors page at 1', () => {
    const r = parsePagination({ page: '-5', limit: '9999' });
    expect(r.page).toBe(1);
    expect(r.limit).toBe(100);
  });

  it('ignores non-numeric garbage', () => {
    expect(parsePagination({ page: 'abc', limit: 'xyz' })).toEqual({ page: 1, limit: 12, skip: 0 });
  });
});

describe('parseSort', () => {
  const allowed = ['price', 'createdAt', 'name'];

  it('parses descending and ascending fields', () => {
    expect(parseSort('-price,name', allowed)).toEqual({ price: -1, name: 1 });
  });

  it('drops fields not in the whitelist', () => {
    expect(parseSort('-password,price', allowed)).toEqual({ price: 1 });
  });

  it('falls back to createdAt desc when nothing valid remains', () => {
    expect(parseSort('hacker', allowed)).toEqual({ createdAt: -1 });
  });
});

describe('paginatedResponse', () => {
  it('reports totals and hasNext correctly', () => {
    const r = paginatedResponse([1, 2], 25, { page: 2, limit: 10 });
    expect(r.pagination).toEqual({ page: 2, limit: 10, total: 25, totalPages: 3, hasNext: true });
  });

  it('handles the last page', () => {
    const r = paginatedResponse([], 25, { page: 3, limit: 10 });
    expect(r.pagination.hasNext).toBe(false);
  });
});
