# Architecture

## System overview

```mermaid
flowchart LR
    subgraph Client
        B[Browser / React SPA]
    end

    subgraph Edge
        N[Nginx / CloudFront + ALB]
    end

    subgraph API["API tier (stateless, horizontally scalable)"]
        S1[Express instance 1]
        S2[Express instance 2]
        SN[Express instance N]
    end

    subgraph Data
        M[(MongoDB\nreplica set)]
        R[(Redis)]
    end

    B -->|HTTPS| N
    N -->|/assets → static files| B
    N -->|/api → round robin| S1 & S2 & SN
    S1 & S2 & SN --> M
    S1 & S2 & SN --> R
```

The API tier is **stateless by design** — no sessions in process memory, no sticky-session requirement. All shared state lives in MongoDB (source of truth) and Redis (cache, refresh-token allowlist, rate-limit counters). That single property is what makes horizontal scaling trivial: add instances behind the load balancer and nothing else changes.

## Request lifecycle

Every request passes through the same middleware pipeline (`server/src/app.js`), in this order — and the order is deliberate:

```
helmet (security headers)
→ cors (origin whitelist, credentials for the refresh cookie)
→ express.json (100kb body cap — cheap DoS guard)
→ cookie-parser
→ express-mongo-sanitize (strips $ and . keys → NoSQL injection)
→ compression
→ morgan → winston (structured logs)
→ rate limiter (Redis-shared fixed window; memory fallback)
→ router: validate(Joi) → authenticate(JWT) → authorize(role) → controller
→ service (business logic) → model (Mongoose)
→ notFound / errorHandler (single choke-point for every error)
```

## Layering rules

```
routes  →  controllers  →  services  →  models
```

| Layer | Responsibility | Forbidden |
| --- | --- | --- |
| Routes | wire URL → middleware chain | logic of any kind |
| Controllers | read req, call one service, write res | business rules, DB queries |
| Services | business logic, transactions, caching, cross-model workflows | touching req/res |
| Models | schema, indexes, hooks, model-scoped helpers | knowledge of HTTP |

Why it matters (and what interviewers probe): services are testable without HTTP, controllers are swappable (REST today, GraphQL resolver tomorrow), and no query logic is ever duplicated across endpoints.

## Error-handling strategy

- `ApiError` — operational errors (bad input, 404s, auth failures) carry a status code and a safe message.
- `catchAsync` — wraps async handlers so rejections reach the error middleware; no try/catch litter.
- The central `errorHandler` converts *known* error families (Mongoose validation, duplicate key E11000, CastError, JWT errors) into consistent JSON, and collapses everything unknown into an opaque 500 — internals never leak to clients.
- `unhandledRejection` triggers graceful shutdown: a process in an unknown state must not keep serving traffic.

## Caching strategy (Redis)

**Pattern: cache-aside** (`utils/cache.js`)

1. Read: try Redis → on miss, query Mongo → store with TTL.
2. Write: invalidate affected keys (`products:list:*`, `products:detail:{id}`) after every catalog mutation.

Decisions worth defending in an interview:

- **TTLs are short** (60s list / 300s detail). Bounded staleness beats complex invalidation; a stale price for ≤60s on a listing page is acceptable, and the checkout path never reads through the cache.
- **Cache keys hash the full normalized query** (filter+sort+page), so different filter combinations can't collide.
- **Invalidation uses SCAN, never KEYS** — KEYS is O(entire keyspace) and blocks the Redis event loop.
- **Redis is optional at runtime.** Every Redis touchpoint (cache, rate limiter, token allowlist) catches failures and degrades: cache misses to Mongo, rate limiting falls back to per-process memory, refresh verification falls back to signature-only. A cache outage degrades performance, never availability.

What Redis holds:

| Keyspace | Purpose | Expiry |
| --- | --- | --- |
| `products:list:{sha1}` | catalog page cache | 60s |
| `products:detail:{id}` | product detail cache | 300s |
| `refresh:{userId}:{jti}` | refresh-token allowlist (revocation, rotation) | = token TTL |
| `rl:{ip}` / `rl:auth:{ip}` | rate-limit counters shared across instances | window |

## Authentication model

- **Access token** (JWT, 15 min): stateless, verified per-request with zero DB hits; carries `sub` + `role`.
- **Refresh token** (JWT, 7 days, httpOnly cookie scoped to `/api/v1/auth`): carries a unique `jti` stored in Redis. **Rotated on every use** — refresh deletes the old `jti` and issues a new one, so a stolen refresh token dies the moment either party uses it. Logout and password change revoke server-side.
- Why the split: pure stateless JWTs can't be revoked; pure server sessions hit the store on every request. Short-lived access + revocable refresh bounds the damage window to 15 minutes while keeping the hot path stateless.
- The SPA keeps the access token **in memory only** (never localStorage — XSS-readable) and silently refreshes on 401 with a single-flight lock.

## Concurrency: the oversell problem

Checkout must never sell stock twice under concurrent requests. Two supported strategies (`services/order.service.js`):

1. **Default — conditional atomic decrement + compensation (saga style):**
   `updateOne({_id, stock: {$gte: qty}}, {$inc: {stock: -qty}})` — the check and the decrement are one atomic single-document operation, so overselling is impossible. If a later item in the cart fails, already-reserved stock is compensated back.
2. **`USE_TRANSACTIONS=true` — multi-document ACID transaction** (requires a replica set, e.g. Atlas): reserve stock, create the order, clear the cart in one all-or-nothing unit.

The default works on any MongoDB topology and demonstrates the more broadly applicable pattern (optimistic, compensation-based); the transaction path demonstrates knowledge of Mongo's ACID capabilities.

## Scaling story (the "what if traffic 100×" question)

1. **Now**: stateless API → horizontal scale behind ALB; Mongo replica set (reads can go to secondaries for non-critical queries); Redis absorbs read traffic on the catalog.
2. **Next**: move product search to a dedicated engine (Atlas Search / OpenSearch); shard orders by `user` (all "my orders" queries stay single-shard); queue side-effects (emails, analytics) through SQS/BullMQ instead of doing them in-request.
3. **Later**: split checkout into its own service (it has the strictest consistency needs), CDN the catalog API for anonymous traffic, CQRS-style read models for dashboards.

## Security model (summary)

| Threat | Mitigation |
| --- | --- |
| Password theft | bcrypt (cost 10), hash `select: false` |
| Token theft via XSS | access token in memory, refresh in httpOnly cookie |
| Stolen refresh token | rotation + server-side revocation list |
| Brute force | strict per-IP limit on `/auth/*` (20 / 15 min) |
| NoSQL injection | `express-mongo-sanitize` + Joi validation on all inputs |
| Mass assignment | Joi `stripUnknown` — only whitelisted fields pass |
| IDOR/BOLA | ownership checks on every object read (`order.service.getOrder`) |
| User enumeration | identical 401 for wrong-password and unknown-email |
| DoS via huge payloads | 100kb JSON body cap, capped pagination limit |
| Secrets in git | `.env` ignored; production fails fast without env-provided secrets |
