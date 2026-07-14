# ShopSphere — Production-Grade MERN E-Commerce Platform

A full-stack e-commerce application built to production standards: layered Express API, MongoDB with deliberate schema/index design, Redis for caching + token revocation + distributed rate limiting, JWT auth with refresh-token rotation, React (Vite) frontend, Docker, and GitHub Actions CI.

Built as an SDE interview portfolio project — every design decision is documented and defensible, and the [interview Q&A bank](docs/INTERVIEW_QUESTIONS.md) covers the questions this project will trigger at companies like Microsoft, Amazon, Adobe, and Atlassian.

## Features

**API**
- JWT auth: short-lived access tokens + rotated, revocable refresh tokens (httpOnly cookie)
- Role-based access control (`user` / `admin`) and object-level ownership checks (IDOR-safe)
- Product catalog: full-text search, filtering, whitelisted sorting, capped pagination
- Cart & checkout with **race-safe stock reservation** (conditional atomic decrements + compensation, or multi-document transactions on a replica set)
- Order lifecycle as an explicit state machine (`pending → paid → shipped → delivered`, cancellation with stock restore)
- Verified-purchase reviews with denormalized rating aggregates
- Redis cache-aside for the catalog, distributed rate limiting, graceful degradation when Redis is down
- Centralized error handling, Joi validation on every input, security headers, NoSQL-injection sanitization, graceful shutdown

**Frontend**
- React 18 + React Router 6, auth context with silent session restore
- Access token in memory only; automatic single-flight refresh on 401
- Protected + role-gated routes, catalog with URL-driven filters, cart, checkout, order history, admin panel

**Infrastructure**
- Multi-stage Dockerfiles (non-root runtime, health checks), docker-compose for the full stack
- GitHub Actions: lint + unit/integration tests against real Mongo/Redis service containers + client build + Docker builds
- AWS deployment blueprint (ECS Fargate, ECR, ALB, Atlas/DocumentDB, ElastiCache, S3+CloudFront)

## Quickstart

```bash
# Option A — full stack with Docker (recommended)
docker compose up --build
# client → http://localhost:3000, API → http://localhost:5000/health

# Option B — run locally (needs MongoDB; Redis optional)
cd server && cp .env.example .env && npm install
npm run seed        # admin@shopsphere.dev / Admin1234, demo@shopsphere.dev / Demo1234
npm run dev         # API on :5000

cd ../client && npm install
npm run dev         # app on :5173 (proxies /api to :5000)
```

## Tests

```bash
cd server
npm test              # unit tests (no external services needed)
npm run test:integration  # requires MongoDB (and optionally Redis) running
npm run test:all      # everything + coverage — what CI runs

cd client
npm test              # vitest + testing-library
```

## Project structure

```
├── server/
│   ├── src/
│   │   ├── config/        # env parsing (fail-fast), db, redis, logger
│   │   ├── models/        # Mongoose schemas + indexes
│   │   ├── controllers/   # HTTP layer: req/res only, no business logic
│   │   ├── services/      # business logic, transactions, caching
│   │   ├── routes/        # endpoint → middleware chain wiring
│   │   ├── middlewares/   # auth, RBAC, validation, rate limit, errors
│   │   ├── validators/    # Joi schemas per resource
│   │   └── utils/         # ApiError, catchAsync, pagination, cache helpers
│   ├── tests/             # unit + integration (supertest against real Mongo)
│   └── scripts/seed.js
├── client/
│   └── src/
│       ├── api/           # axios instance + silent-refresh interceptor
│       ├── context/       # AuthContext (session restore, login/logout)
│       ├── components/    # Navbar, ProtectedRoute, ProductCard
│       └── pages/         # catalog, detail, cart, checkout, orders, admin
├── docs/                  # ← the study material
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## Documentation

| Doc | What it covers |
| --- | --- |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System diagram, request lifecycle, layering rules, caching & scaling strategy, security model |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Every collection, every index and *why*, embed-vs-reference decisions |
| [API_DESIGN.md](docs/API_DESIGN.md) | Full endpoint reference, response envelope, error contract, versioning, pagination |
| [DEPLOYMENT_AWS.md](docs/DEPLOYMENT_AWS.md) | Two deployment paths (EC2 starter / ECS Fargate production), ECR, ALB, secrets, CD pipeline |
| [IMPLEMENTATION_GUIDE.md](docs/IMPLEMENTATION_GUIDE.md) | Step-by-step build order (10 phases) to rebuild this project from scratch |
| [INTERVIEW_QUESTIONS.md](docs/INTERVIEW_QUESTIONS.md) | 50+ interview Q&As grounded in this codebase — Node, MongoDB, Redis, auth, system design, Docker/CI |

## Environment variables

See [`server/.env.example`](server/.env.example). In production, secrets come from AWS Secrets Manager / SSM — the server **refuses to boot** without them (`src/config/env.js`).

## License

MIT
