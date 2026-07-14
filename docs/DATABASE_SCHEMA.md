# Database Schema

MongoDB via Mongoose. Five collections. Every index exists for a named query — no speculative indexes (each one costs write throughput and RAM).

```mermaid
erDiagram
    USER ||--o| CART : "owns (1:1)"
    USER ||--o{ ORDER : places
    USER ||--o{ REVIEW : writes
    PRODUCT ||--o{ REVIEW : receives
    CART }o--o{ PRODUCT : references
    ORDER }o--o{ PRODUCT : "snapshots"

    USER {
        ObjectId _id
        string name
        string email UK
        string password "bcrypt, select:false"
        string role "user|admin"
    }
    PRODUCT {
        ObjectId _id
        string name
        string slug UK
        int price "paise (integer)"
        string category
        string brand
        int stock
        float ratingAvg "denormalized"
        int ratingCount "denormalized"
        bool isActive "soft delete"
    }
    CART {
        ObjectId _id
        ObjectId user UK
        array items "[{product, quantity}]"
    }
    ORDER {
        ObjectId _id
        ObjectId user
        array items "[{product, name, price, quantity}] SNAPSHOT"
        int totalAmount
        string status "state machine"
        object shippingAddress "embedded"
        object payment "embedded"
    }
    REVIEW {
        ObjectId _id
        ObjectId product
        ObjectId user
        int rating "1-5"
        string comment
    }
```

## Collections & indexes

### users
| Field | Type | Notes |
| --- | --- | --- |
| name | String | max 80 |
| email | String | unique index, lowercase |
| password | String | bcrypt hash, `select: false` — never fetched unless explicitly requested |
| role | String | enum `user` \| `admin` |

Indexes: `{email: 1}` unique — login lookup + duplicate prevention enforced by the DB, not application code (app-level checks race under concurrency).

### products
| Field | Type | Notes |
| --- | --- | --- |
| name, slug | String | slug unique (SEO-friendly URLs) |
| description | String | |
| price | Number | **integer paise/cents** — floats and money don't mix (`0.1 + 0.2 !== 0.3`) |
| category, brand | String | lowercased for consistent filtering |
| stock | Number | min 0; decremented atomically at checkout |
| ratingAvg, ratingCount | Number | **denormalized** from reviews (see below) |
| isActive | Boolean | soft delete |
| createdBy | ObjectId → User | |

Indexes:
- `{name: "text", description: "text"}` weighted 5:1 — powers `?q=` search
- `{category: 1, price: 1}` compound — the dominant browse pattern is "filter by category, sort by price"; equality field first, range/sort field second (ESR rule)
- `{createdAt: -1}` — default "newest" ordering

### carts
One document per user (`{user: 1}` unique). Items hold **references + quantity only** — prices are read live at display time and only frozen at order time. A cart with stale embedded prices would show wrong totals after any repricing.

### orders
| Field | Notes |
| --- | --- |
| items | **snapshots**: `{product, name, price, quantity}` embedded |
| totalAmount | computed server-side, never trusted from the client |
| status | enum with an enforced state machine: `pending → paid → shipped → delivered`; `pending/paid → cancelled` |
| shippingAddress | embedded — read with the order 100% of the time |
| payment | method, transactionId, paidAt |

Indexes: `{user: 1, createdAt: -1}` — covers the hottest query, "my orders, newest first", with zero in-memory sort. `{status: 1}` — admin dashboards.

**Why snapshot instead of reference?** An order is an immutable historical fact. If items only referenced products, renaming or repricing a product would silently rewrite history; deleting one would corrupt it. This is the classic denormalization-on-purpose answer interviewers look for.

### reviews
| Field | Notes |
| --- | --- |
| product, user | compound **unique** index `{product: 1, user: 1}` — one review per user per product, enforced by the DB |
| rating | 1–5 |
| comment | optional |

Creating/deleting a review recomputes `ratingAvg`/`ratingCount` on the product via an aggregation pipeline (`Review.recalculateProductRating`).

**Why denormalize ratings?** Product listings are read thousands of times more often than reviews are written. Without denormalization every catalog page needs a `$lookup` + `$group` across reviews. Trade-off: a tiny window of inconsistency after a write — acceptable for ratings, recomputed on the next review anyway.

## Design decisions cheat-sheet

| Decision | Choice | Why |
| --- | --- | --- |
| Money | integer minor units | float rounding corrupts totals |
| Order items | embed (snapshot) | immutable history |
| Cart items | reference | always-live prices |
| Ratings | denormalize onto product | read-heavy; avoids $lookup per listing |
| Product delete | soft (`isActive`) | orders keep valid refs; restorable |
| Review uniqueness | DB unique index | app-level checks race |
| Stock control | conditional `$inc` | single-doc atomicity beats read-then-write |
| users.email uniqueness | DB unique index | same reason |

## Embed vs reference — the general rule

Embed when data is (a) always read together with the parent, (b) bounded in size, and (c) owned exclusively by the parent (shippingAddress, order items). Reference when data is shared, unbounded, or queried independently (products, users, reviews). The 16MB document cap and MongoDB's lack of cross-document joins (outside `$lookup`) are the forcing functions.
