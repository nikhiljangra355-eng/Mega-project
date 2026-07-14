# Step-by-Step Implementation Guide

The build order used for this repo, in 10 phases. Each phase ends in a working, testable state — that's the habit interviewers want to hear about ("how do you approach building a system from scratch?").

## Phase 1 — Skeleton & config (foundation)
1. `server/`: `npm init`, install express/mongoose/dotenv/winston.
2. Write `config/env.js` first — parse and validate env vars in one place; **fail fast in production** if secrets are missing.
3. `config/db.js` (connect with retry + backoff), `config/logger.js` (winston; JSON logs in prod).
4. Minimal `app.js` with `/health` + `index.js` with graceful shutdown (SIGTERM → close server → close connections).

✅ Checkpoint: `curl localhost:5000/health` returns `{status:"ok"}`.

## Phase 2 — Error handling before features
1. `ApiError` (operational errors carry status codes), `catchAsync`, `notFound`, central `errorHandler` translating Mongoose/JWT/duplicate-key errors.
2. Response envelope convention: `{success, data}` / `{success:false, message, details}`.

Why before features? Every subsequent endpoint gets consistent errors for free. Retrofitting error handling is far more painful.

## Phase 3 — Users & auth
1. User model: unique email index, bcrypt in a pre-save hook, `select:false` on password, sanitized `toJSON`.
2. Token service: access JWT (15m) + refresh JWT (7d, unique `jti`).
3. Auth service/controller/routes: register, login (identical error for both failure modes — no user enumeration), refresh (rotation!), logout. Refresh token in an httpOnly cookie.
4. `authenticate` + `authorize(...roles)` middlewares.

✅ Checkpoint: full auth flow works in curl/Postman including cookie-based refresh.

## Phase 4 — Validation & hardening
1. Joi schemas per resource; `validate` middleware with `stripUnknown` (mass-assignment guard).
2. helmet, CORS with credentials, body-size cap, mongo-sanitize, rate limiter (strict on `/auth`).

## Phase 5 — Product catalog
1. Product model + the three indexes (text, category+price, createdAt) — write the queries first, then design indexes for them.
2. Pagination/sort utils (capped limit, whitelisted sort fields).
3. Admin CRUD + public list/detail. Soft delete.

✅ Checkpoint: search, filter, sort, paginate via curl.

## Phase 6 — Redis
1. `config/redis.js` — optional dependency, degrade gracefully.
2. Cache-aside util (`getOrSet`, SCAN-based invalidation) → wrap catalog reads, invalidate on writes.
3. Move refresh-token jtis into Redis (real revocation) and rate-limit counters (multi-instance correctness).

## Phase 7 — Cart & orders (the hard part)
1. Cart model (one per user, references + quantities) and CRUD.
2. Order model with **snapshot items** and the status state machine.
3. Checkout: conditional atomic stock decrement (`stock: {$gte: qty}` filter + `$inc`), compensation on partial failure, optional multi-document transaction path. Price totals computed server-side from DB reads.
4. Cancel (restore stock), admin status transitions with legality checks.

✅ Checkpoint: overselling is impossible even with concurrent checkouts (prove it with the integration test).

## Phase 8 — Reviews
Compound unique index (product+user), verified-purchase gate (delivered order containing the product), denormalized rating recalc via aggregation.

## Phase 9 — Tests & CI
1. Unit tests: pure utils + middlewares (no I/O).
2. Integration tests: supertest against the real app with a real Mongo — auth flows, RBAC, IDOR guard, the overselling case, state-machine legality.
3. GitHub Actions: mongo+redis **service containers**, lint + tests + client build + docker builds. Cache npm. Branch protection on green CI.

## Phase 10 — Frontend & shipping
1. Vite + React: axios instance (memory token + single-flight silent refresh on 401), AuthContext with session restore, ProtectedRoute (role-aware), pages (catalog with URL-driven filters → detail → cart → checkout → orders → admin).
2. Multi-stage Dockerfiles (non-root, HEALTHCHECK), nginx.conf (SPA fallback + `/api` proxy), docker-compose with healthcheck-gated startup order.
3. Deploy per [DEPLOYMENT_AWS.md](DEPLOYMENT_AWS.md).

## Habits that make this "production-level"
- Fail fast on misconfiguration; degrade gracefully on dependency failure (know which is which).
- Every index justified by a query; every cache key has a TTL and an invalidation path.
- The DB enforces invariants (unique indexes, conditional updates) — application checks alone always race.
- Controllers thin, services testable, errors centralized.
- CI runs the same tests you run locally, against real databases.
