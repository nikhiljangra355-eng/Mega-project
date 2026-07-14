# Interview Questions & Answers

Grounded in this codebase — every answer can be backed by pointing at a file. Format: the question as asked in interviews, then the answer you should give.

## How to pitch this project (2-minute version)

> "I built an e-commerce platform with a stateless Express API, MongoDB, and Redis. The interesting engineering problems were: (1) race-safe checkout — I prevent overselling with conditional atomic decrements, with an optional multi-document transaction mode; (2) auth — short-lived access tokens plus rotated, server-side-revocable refresh tokens in httpOnly cookies; (3) performance — cache-aside on the catalog with Redis, deliberate compound indexes designed from the query patterns, denormalized rating aggregates. It's fully tested (unit + integration against real Mongo in CI), containerized, and designed to scale horizontally because no state lives in the API process."

---

## Node.js & Express

**1. How does Node handle 10,000 concurrent requests with one thread?**
The event loop. All I/O (DB queries, network) is non-blocking: Node dispatches the operation, registers a callback, and keeps processing other requests; libuv's thread pool handles the few genuinely blocking operations (fs, crypto, DNS). CPU-bound work is the enemy — it blocks the loop for everyone. In this project the CPU-heavy operation is bcrypt, which is why bcryptjs's async API is used (it yields between rounds), and why heavy work in general belongs in worker threads or a queue.

**2. What happens if a promise rejects inside an Express handler?**
In Express 4, nothing good — the request hangs; the error never reaches error middleware. That's why every async handler here is wrapped in `catchAsync` (`utils/catchAsync.js`), which forwards rejections to `next()`. A process-level `unhandledRejection` handler triggers graceful shutdown as the last line of defense — a process in an unknown state shouldn't keep serving traffic.

**3. Why does middleware order matter? Walk me through yours.**
Each middleware can short-circuit the pipeline, so cheap/security-critical checks come first: helmet (headers) → CORS → body parsing with a 100kb cap (reject huge payloads before doing any work) → mongo-sanitize (neutralize injection before anything reads the body) → rate limiter (reject abusers before hitting the DB) → route-level validate → authenticate → authorize → controller. Error handler last, because Express finds it by argument arity after all routes fail.

**4. How do you scale a Node app beyond one core / one machine?**
Per machine: cluster mode or PM2 (N processes per core). Across machines: horizontal replicas behind a load balancer — which only works if the app is stateless. That's a design property, not an afterthought: this API keeps sessions, rate-limit counters and cache in Redis/Mongo, so any instance can serve any request. Sticky sessions are the smell that says someone stored state in process memory.

**5. Explain graceful shutdown and why it matters.**
On SIGTERM (sent by ECS/k8s before killing a container): stop accepting new connections, let in-flight requests finish (bounded by a 10s force-exit timer), close DB/Redis connections, exit 0 (`src/index.js`). Without it, every deploy/scale-in drops live requests.

## MongoDB

**6. How did you decide your indexes?**
From the queries, never speculatively — each index costs write throughput and RAM. Examples: `{user:1, createdAt:-1}` on orders covers "my orders newest-first" with no in-memory sort; `{category:1, price:1}` follows the ESR rule (equality field first, then sort/range field) for the dominant browse query; a weighted text index powers search. I'd verify with `explain()` — the goal is IXSCAN with a tight `totalDocsExamined`, not COLLSCAN.

**7. Embedding vs referencing — how do you choose?**
Embed what is read together, bounded, and exclusively owned (order's shippingAddress and item snapshots). Reference what is shared, unbounded, or independently queried (products, reviews). Two forcing functions: the 16MB doc limit and the absence of joins outside `$lookup`. My cart references products (prices must be live); my orders embed snapshots (history must be immutable) — same relationship, opposite choices, driven by the read pattern.

**8. How do you prevent overselling with concurrent checkouts?**
Never read-then-write — two requests both read stock=1 and both decrement. I use a conditional atomic update: `updateOne({_id, stock:{$gte: qty}}, {$inc:{stock:-qty}})`. The filter and update execute atomically on a single document, so one of the two concurrent buyers gets `modifiedCount: 0` and a clean 400. For multi-item carts, items reserved before a failure are compensated back (saga pattern). With a replica set I can instead wrap reserve+create+clear-cart in a multi-document transaction (`USE_TRANSACTIONS=true` path in `order.service.js`) — but the conditional-update pattern is the more universally applicable answer.

**9. When do you need MongoDB transactions, and what do they cost?**
When an invariant spans multiple documents/collections and compensation is unacceptable — classically money movement between accounts. They require a replica set, hold locks, add latency, and abort under write conflicts (needing retry logic). Design-first answer: model data so single-document atomicity suffices, reach for transactions when it genuinely doesn't.

**10. Why denormalize `ratingAvg` onto Product? Isn't duplication bad?**
Read/write asymmetry: listings are read orders of magnitude more than reviews are written. Without denormalization, every catalog page pays a `$lookup`+`$group` over reviews. The cost is a recompute-on-review-write (aggregation in `Review.recalculateProductRating`) and a small consistency window — fine for ratings. "Normalize for writes, denormalize for reads, choose per-field" is the answer.

**11. How would you handle 10M products?**
Indexes get me far; then: dedicated search engine (Atlas Search/OpenSearch) for text+facets since Mongo text search is limited; cursor-based pagination instead of skip/limit (skip walks all skipped docs — `?after=<lastId>` with an indexed range query is O(log n)); sharding with a shard key matching the access pattern (category or hashed _id); read replicas for catalog reads.

**12. SQL vs NoSQL — why MongoDB here?**
Honest answer: this domain fits either; PostgreSQL would also be a fine choice. Mongo fits because: catalog documents are naturally heterogeneous (per-category attributes), the read patterns are document-shaped (an order with its items is one read), horizontal scaling is built in, and schema iteration is fast early in a product's life. What I'd say in the interview: the deciding factors are the team's operational maturity with each, the transactional requirements, and query patterns — not fashion.

## Redis & caching

**13. Explain your caching strategy end-to-end.**
Cache-aside on the catalog: read tries Redis, misses go to Mongo and populate with a TTL (60s lists, 300s details); catalog writes invalidate `products:*` keys. Key design: SHA1 of the normalized query (filter+sort+page) so distinct filters can't collide. Checkout deliberately bypasses the cache — stock decisions always read the source of truth. Short TTLs mean even a missed invalidation self-heals in a minute.

**14. What happens when Redis goes down?**
Nothing user-visible except latency. Every Redis call site catches failures: cache degrades to direct Mongo reads, rate limiting falls back to per-process memory counters, refresh-token verification falls back to signature+expiry checks. This is a deliberate stance: for these concerns, availability beats strict consistency. I'd page on it, but I wouldn't 500.

**15. Cache invalidation — "the hardest problem." How do you handle it?**
Three layers of defense: (1) explicit invalidation on every catalog write; (2) short TTLs as a self-healing bound on staleness; (3) never caching where staleness is unacceptable (checkout, auth). Also: invalidation uses SCAN with a pattern, never KEYS — KEYS is O(keyspace) and blocks Redis's single thread.

**16. Why is Redis fast, and what are its limits?**
In-memory data structures, single-threaded command execution (no lock contention), O(1)/O(log n) operations. Limits: dataset must fit RAM (this compose file sets `maxmemory` with `allkeys-lru` eviction); single-threaded means one slow command (KEYS, huge SMEMBERS) stalls everything; persistence (RDB/AOF) is configurable but it's a cache here, not a source of truth.

**17. What else does Redis do in your system besides caching?**
(1) Refresh-token allowlist — `refresh:{userId}:{jti}` keys make stateless JWTs revocable; (2) distributed rate limiting — INCR+EXPIRE counters shared by all API instances, so the limit holds no matter which instance serves the request.

## Auth & security

**18. Walk me through your auth design and justify it.**
Two tokens. Access: 15-minute JWT, verified statelessly on every request (zero DB hits on the hot path), carries userId+role. Refresh: 7-day JWT in an httpOnly cookie scoped to `/api/v1/auth`, carrying a unique `jti` stored in Redis. Refresh is **rotated** on every use — old jti deleted, new one issued — so a stolen refresh token dies as soon as either the thief or the victim uses it. Logout and password change revoke jtis server-side. This answers the classic "JWTs can't be revoked" objection: the access token's revocation window is bounded at 15 minutes, the refresh token is fully revocable.

**19. Where do you store tokens client-side and why?**
Access token in JS memory only — localStorage is readable by any XSS payload. Refresh token in an httpOnly cookie — the browser attaches it, JS can't read it. On page reload the SPA silently calls `/auth/refresh` to restore the session (AuthContext). CSRF exposure from the cookie is limited by `SameSite=Lax`, the cookie's narrow path, and the fact that state-changing endpoints require the Bearer header (which a cross-site form can't set).

**20. How do you prevent NoSQL injection?**
`{email: {$gt: ""}}` in a login body would match any user if passed raw to `findOne`. Two layers: `express-mongo-sanitize` strips `$`/`.` keys from all inputs, and Joi validation rejects non-string types before they reach a query. Defense in depth — either alone would suffice; both is cheap.

**21. What's IDOR and where do you defend it?**
Insecure Direct Object Reference: authenticated user A fetches `/orders/{B's id}`. Authentication says who you are; it doesn't say what's yours. Every object read enforces ownership: `order.service.getOrder` compares `order.user` to the requester (admin override). There's an integration test proving a stranger gets 403. Also related: cart routes derive the user from the token, never from a URL param.

**22. How do you store passwords and why bcrypt?**
bcrypt with cost 10, in a Mongoose pre-save hook, hash marked `select: false`. bcrypt is deliberately slow and salted per-hash: rainbow tables useless, brute force expensive, and the cost factor rises as hardware improves. General-purpose hashes (SHA-256) are wrong precisely because they're fast. Argon2 is the newer alternative; bcrypt remains fine.

**23. Name five other attack vectors and your mitigations.**
Brute-force login → strict per-IP limit on auth routes (20/15min). User enumeration → identical 401 for wrong-password vs unknown-email. Mass assignment (`{"role":"admin"}` in register body) → Joi `stripUnknown` whitelists fields. Payload DoS → 100kb body cap, pagination limit cap. Clickjacking/sniffing → helmet's headers. Plus: secrets never in git (fail-fast env validation), soft-scoped CORS with a named origin.

## System design (this project as the anchor)

**24. Your product listing p99 is 800ms. Debug it.**
Measure first: APM/logs to split time across cache, Mongo, serialization. Likely suspects in order: cache misses (check hit rate; maybe TTL too short or keys too fragmented), missing index for a new filter combination (`explain()` — look for COLLSCAN or in-memory SORT), unbounded `limit`, N+1 populates. Fixes map one-to-one. If it's genuinely load: read replicas, then CDN for anonymous catalog traffic.

**25. Design flash-sale checkout (1000 units, 100k buyers at 10:00).**
The DB can't take 100k concurrent conditional decrements gracefully. Move the hot counter to Redis: `DECR stock:{sku}` is atomic and in-memory — non-negative result means you won a reservation (short TTL), then the order flows through a queue (SQS) to be persisted at a rate Mongo can absorb; payment confirms the reservation or it expires and the counter increments back. Everyone else gets an instant, cheap "sold out". Key ideas interviewers want: separate the contention point from the persistence, make reservation atomic, make the failure path cheap, protect the DB with a queue.

**26. How would you add payments (Stripe/Razorpay) correctly?**
Never trust the client with amounts. Flow: create order in `pending` with server-computed total → create a payment intent for that amount → client confirms with the provider → provider **webhook** (signature-verified) transitions the order to `paid`. Idempotency everywhere: webhooks retry, so handlers must be idempotent (check current state before transitioning — my status state machine already enforces legal transitions); `POST /orders` should accept an `Idempotency-Key` so a double-clicked checkout doesn't double-order. Reconciliation job for webhooks that never arrive.

**27. Where do WebSockets fit if you add order-status live updates?**
Socket.io/ws on a separate concern: order-service publishes status changes (Redis pub/sub so any API instance can push to any connected client regardless of which instance holds the socket), clients subscribe to their own order channels after JWT auth on the socket handshake. Fallback: polling `GET /orders/:id`. Mention sticky sessions or a pub/sub backplane — that's the multi-instance gotcha.

**28. Monolith vs microservices — why is this a monolith?**
Because it should be. One team, one domain, no independent scaling needs yet — a well-layered monolith deploys atomically, debugs easily, and refactors cheaply. The layering (controllers/services/models per resource) means service boundaries already exist in code; if checkout's consistency needs or catalog's read volume ever diverge hard, those seams become network boundaries. "Microservices solve organizational scaling problems; you extract services when boundaries stabilize" is the senior answer.

## React

**29. How does your token refresh work in the SPA without logging users out?**
Axios response interceptor: on 401 (except auth endpoints), call `/auth/refresh`, then replay the original request. Two subtleties: a `_retried` flag prevents infinite loops, and refresh is **single-flight** — concurrent 401s share one refresh promise. That matters because refresh tokens are single-use (rotation): two parallel refresh calls would race and one would be rejected as revoked.

**30. How do you protect routes client-side, and is that security?**
`ProtectedRoute` checks the auth context: waits for the initial session-restore (so hard refreshes don't bounce logged-in users), redirects anonymous users to login preserving the intended destination, and checks roles for admin routes. And no — it's UX, not security. The API enforces everything server-side; the client checks only prevent confusing dead-end screens.

**31. What state management do you use and why not Redux?**
Server data lives on the server; the client fetches per page and keeps it in local component state; the only genuinely global client state is the auth session — one Context. Redux (or Zustand/React Query) earns its place when there's substantial shared, cached, cross-page client state. Adding it here would be résumé-driven development; being able to say when you'd introduce it (React Query first, for server-state caching/refetching) is the stronger signal.

## Docker & CI/CD

**32. Walk through your Dockerfile decisions.**
Multi-stage: deps stage runs `npm ci --omit=dev`; runtime stage copies only node_modules + src — no dev toolchain in the final image (smaller, fewer CVEs). `node:20-alpine` base. Runs as the unprivileged `node` user — a container escape from root-in-container is a much worse day. HEALTHCHECK hits `/health` so orchestrators can restart unhealthy containers and gate rollouts. Client image: build stage compiles Vite output, final image is just nginx + static files.

**33. Why `npm ci` and not `npm install` in CI/Docker?**
`ci` installs exactly the lockfile (reproducible builds), fails if lockfile and package.json disagree, and is faster (deletes node_modules, no resolution). `install` may rewrite the lockfile — builds stop being deterministic.

**34. Describe your CI pipeline and one deliberate choice in it.**
On every PR: server job (lint → unit + integration tests with coverage) against **real MongoDB and Redis service containers**, client job (tests + production build), then Docker image builds gated on both. The deliberate choice: integration tests hit a real Mongo, not mocks — unique indexes, state machine transitions and the oversell guard are exactly the things mocks can't verify. Also: npm caching, concurrency cancellation for stale pushes, and a commented deploy stage using OIDC role assumption instead of stored AWS keys.

**35. How do zero-downtime deploys work here?**
Rolling: new tasks start → pass `/health` → enter the ALB target group → old tasks get SIGTERM → graceful shutdown drains in-flight requests → deregistered. The pieces that make it work are in the repo: the health endpoint, the SIGTERM handler, and statelessness (any instance can pick up any user mid-session).

## Behavioral / project-defense

**36. Hardest bug or problem in this project?**
Pick the checkout race and tell it as a story: "My first checkout implementation read stock, checked it, then decremented — it passed every sequential test. I realized two concurrent requests would both pass the check. I rewrote it as a conditional atomic update where the check IS the write, wrote an integration test that drains stock between cart-fill and checkout to prove the guard, and added a compensation path for multi-item carts. Lesson: correctness under concurrency has to be designed at the data layer; tests that don't model concurrency give false confidence."

**37. What would you do differently with more time?**
Prioritized: (1) idempotency keys on checkout; (2) React Query + optimistic updates on the client; (3) OpenAPI spec generated from the Joi schemas; (4) cursor pagination for large collections; (5) observability — OpenTelemetry traces, RED metrics dashboards; (6) payment integration with webhook reconciliation. Naming concrete next steps with reasons signals engineering maturity better than claiming completeness.

**38. Why should we believe this is "production-level"?**
Because the non-features are there: fail-fast config validation, graceful shutdown, structured logs, health checks, rate limiting, centralized error handling that never leaks internals, DB-enforced invariants, integration tests against real infrastructure in CI, non-root containers, secrets kept out of git, and documented degradation behavior for every dependency failure. Features demo well; these are what pages you at 3am when they're missing.
