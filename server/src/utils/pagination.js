const MAX_LIMIT = 100;

/**
 * Parses `page` and `limit` query params into safe skip/limit values.
 * Caps `limit` to prevent a client from requesting unbounded result sets.
 */
function parsePagination(query = {}) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 12, 1), MAX_LIMIT);
  return { page, limit, skip: (page - 1) * limit };
}

/**
 * Builds a Mongo sort object from `?sort=-price,name`, allowing only
 * whitelisted fields so clients cannot sort on unindexed/private fields.
 */
function parseSort(sortParam, allowedFields, fallback = '-createdAt') {
  const raw = (sortParam || fallback).split(',');
  const sort = {};
  raw.forEach((token) => {
    const desc = token.startsWith('-');
    const field = desc ? token.slice(1) : token;
    if (allowedFields.includes(field)) sort[field] = desc ? -1 : 1;
  });
  return Object.keys(sort).length ? sort : { createdAt: -1 };
}

/** Standard envelope for paginated responses. */
function paginatedResponse(items, total, { page, limit }) {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      hasNext: page * limit < total,
    },
  };
}

module.exports = { parsePagination, parseSort, paginatedResponse, MAX_LIMIT };
