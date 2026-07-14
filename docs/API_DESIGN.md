# API Design

Base URL: `/api/v1` (URL versioning: breaking changes ship as `/api/v2` while v1 keeps serving old clients).

## Conventions

**Response envelope** — every response has the same shape:

```jsonc
// success
{ "success": true, "data": { ... } }

// error
{ "success": false, "message": "Validation failed", "details": ["'price' must be a number"] }
```

**Status codes**: 200 read/update, 201 create, 204 delete, 400 validation, 401 unauthenticated, 403 unauthorized, 404 missing, 409 conflict (duplicate email/review), 429 rate limited, 500 opaque server error.

**Pagination** (all list endpoints): `?page=1&limit=12` (limit capped at 100 server-side):

```jsonc
{ "items": [...], "pagination": { "page": 1, "limit": 12, "total": 57, "totalPages": 5, "hasNext": true } }
```

**Auth**: `Authorization: Bearer <accessToken>` header. Refresh token travels only as an httpOnly cookie scoped to `/api/v1/auth` (body fallback exists for non-browser clients).

## Endpoints

### Auth — `/api/v1/auth` (strict rate limit: 20 req / 15 min / IP on register+login)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/register` | — | Create account → `{user, accessToken}` + refresh cookie |
| POST | `/login` | — | Login → `{user, accessToken}` + refresh cookie |
| POST | `/refresh` | cookie | Rotate refresh token → new `{user, accessToken}` |
| POST | `/logout` | cookie | Revoke refresh token, clear cookie |

```http
POST /api/v1/auth/register
{ "name": "Alice", "email": "alice@example.com", "password": "Passw0rd123" }

201 → { "success": true, "data": { "user": {...}, "accessToken": "eyJ..." } }
Set-Cookie: refreshToken=...; HttpOnly; Path=/api/v1/auth; SameSite=Lax
```

### Users — `/api/v1/users`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/me` | user | Current profile |
| PATCH | `/me` | user | Update name / password (password change revokes all sessions) |

### Products — `/api/v1/products`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/` | — | List. Filters: `q` (text search), `category`, `brand`, `minPrice`, `maxPrice`; `sort` whitelist: `price`, `-price`, `ratingAvg`, `-ratingAvg`, `name`, `createdAt` |
| GET | `/:id` | — | Detail (404 if soft-deleted) |
| POST | `/` | admin | Create |
| PATCH | `/:id` | admin | Partial update |
| DELETE | `/:id` | admin | Soft delete → 204 |

```http
GET /api/v1/products?category=electronics&maxPrice=800000&sort=-ratingAvg&page=1&limit=12
```

### Reviews — nested under products

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/products/:productId/reviews` | — | List reviews |
| POST | `/products/:productId/reviews` | user | Create (verified purchase only; one per user — 409 on repeat) |
| DELETE | `/reviews/:id` | owner/admin | Delete → 204 |

### Cart — `/api/v1/cart` (all require auth; cart is derived from the token's user — no user id in the URL)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Cart with live prices + computed totals |
| POST | `/items` | `{productId, quantity}` — add/merge |
| PATCH | `/items/:productId` | `{quantity}` — set quantity |
| DELETE | `/items/:productId` | Remove item |

### Orders — `/api/v1/orders`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/` | user | Checkout from cart: `{shippingAddress, paymentMethod}`. Atomic stock reservation; 400 on insufficient stock |
| GET | `/` | user | My orders (paginated) |
| GET | `/:id` | owner/admin | Detail — 403 for anyone else (IDOR guard) |
| POST | `/:id/cancel` | owner/admin | Cancel `pending` order; restores stock |
| GET | `/admin/all` | admin | All orders, `?status=` filter |
| PATCH | `/:id/status` | admin | Advance state machine; illegal transitions → 400 |

### Ops

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | `{status, uptime, mongo, redis}` — Docker HEALTHCHECK / ALB target checks |

## Design rationale (interview talking points)

- **Nouns, not verbs** — the URL names the resource; the HTTP method is the verb. The one pragmatic exception: `POST /orders/:id/cancel`, because cancellation has side effects (stock restore) beyond a status field write, and `PATCH {status: "cancelled"}` would hide that.
- **Server computes money.** The client never sends prices or totals; checkout re-reads prices from the DB. Anything else is exploitable.
- **Validation before authentication before authorization** per route, so requests fail as early and cheaply as possible.
- **Idempotency**: GET/PUT/DELETE are idempotent by construction; logout is deliberately idempotent (double-logout is a no-op). A production payment flow would add an `Idempotency-Key` header on `POST /orders` — discussed in INTERVIEW_QUESTIONS.md.
- **`limit` is capped at 100** and `sort` is whitelisted — clients can't weaponize pagination or sort on unindexed fields.
