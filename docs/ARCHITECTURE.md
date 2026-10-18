# Hoardr — Architecture & Delivery Plan

A social network for hobby collectors (trading cards, video games, toys, figurines, LEGO, retro tech) to showcase collections, connect with like-minded collectors, and trade items — including multi-party trade chains.

**Stack:** React Native (mobile frontend) · Python (backend) · PostgreSQL (database)

This document covers the full lifecycle: discovery, UX design, system architecture, data model, API design, infrastructure, security/trust, QA, delivery roadmap, and operations.

---

## 1. Guiding Principles

1. **Mobile-first, offline-tolerant.** Collectors browse/add items at conventions, flea markets, and basements with spotty connectivity.
2. **Trust is the product.** Trading only works if people believe the other party will deliver. Trust & safety is not a bolt-on — it shapes the data model and the roadmap order.
3. **API-first backend.** The backend serves mobile today, but should not assume mobile is the only client (web companion, partner integrations later).
4. **Boring, proven tech first.** Monolith-first backend, managed infra, well-known libraries. Split into services only when a concrete scaling or team-ownership problem demands it.
5. **Build the catalog layer once, reuse everywhere.** Barcode scanning, IGDB/BrickLink/TCG lookups, and item metadata are shared infrastructure used by showcase, wishlist, and trade matching alike.

---

## 2. Phase 0 — Discovery & Product Definition (2–3 weeks)

Deliverables before any design or code work starts:

- **Personas**: e.g., "The Completionist" (chasing full sets, cares about completion %), "The Trader" (active trade chains, cares about matching + trust), "The Storyteller" (posts about the hunt, cares about social feed), "The Casual Browser" (follows collections, rarely trades).
- **Core user journeys** mapped end-to-end: add an item → tag for trade → get matched → negotiate → complete trade → leave rating.
- **Success metrics** defined up front (so analytics/instrumentation can be built in from day one):
  - Activation: % of signups who add ≥3 items in first session.
  - Engagement: weekly active collectors, items added/week, posts/week.
  - Trading health: match-to-proposal rate, proposal-to-completion rate, time-to-first-trade.
  - Trust: dispute rate per completed trade, report rate per active user.
- **Legal/compliance scoping**: GDPR/CCPA data handling, minimum age (13+ typical with COPPA implications — decide and document), in-app trading vs. payments (decide early: **item-for-item trade only, no currency/escrow in v1** — this avoids money-transmitter/marketplace-payment regulatory burden), content moderation obligations (App Store/Play Store require a reporting mechanism for UGC).
- **Scope the "no" list for v1** explicitly: no cash sales, no shipping-label purchase integration, no in-app payments, no public marketplace search engine indexing. Write this down — it's the single biggest driver of schedule risk if it creeps.

---

## 3. Phase 1 — UX / Product Design (3–5 weeks, overlaps Phase 2 start)

1. **Information architecture**: sitemap of Collection, Feed, Discover/Match, Trades, Groups/Events, Profile.
2. **Wireframes** (low-fidelity) for the core flows: add item (incl. barcode scan), shelf/display-case customization, wishlist tagging, trade proposal + counteroffer, trade chain visualization, profile/trust badges.
3. **Design system**: component library (typography, color, spacing, iconography) built in Figma, then translated to a React Native component library (Section 5.1) — treat this as a shared contract between design and mobile eng.
4. **Prototype + usability testing** on the two highest-risk flows: (a) multi-party trade chain comprehension — this is a genuinely novel UX, test it with real users before building; (b) collection shelf/display-case customization (performance + delight-critical).
5. **Accessibility pass**: dynamic type, screen reader labels, color contrast — bake in now, not post-launch.

Output: signed-off Figma file + clickable prototype, used as the spec for Phase 4 mobile work.

---

## 4. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["React Native App (iOS/Android)"]
        UI[UI / Navigation]
        Local[(Local SQLite\noffline cache)]
    end

    subgraph Edge["Edge / Gateway"]
        CDN[CDN - static & media]
        APIGW[API Gateway / Load Balancer\nTLS termination, rate limiting]
    end

    subgraph Backend["Backend (Python, containers)"]
        API[FastAPI App Servers\nREST + WebSocket]
        Worker[Celery Workers\nasync jobs]
        Beat[Celery Beat\nscheduled jobs]
        Match[Trade Matching Service\n(graph cycle detection)]
    end

    subgraph Data["Data Layer"]
        PG[(PostgreSQL\nprimary DB + PostGIS)]
        Redis[(Redis\ncache, queue, pubsub, sessions)]
        Search[(OpenSearch\nfull-text + geo search)]
        S3[(Object Storage\nS3 / R2 - photos)]
    end

    subgraph External["External Services"]
        IGDB[IGDB API]
        Brick[BrickLink / Rebrickable]
        TCG[TCG Price APIs]
        UPC[UPC/Barcode Lookup]
        FCM[Firebase Cloud Messaging]
        Mod[Image Moderation API]
        Social[Apple/Google Sign-In]
    end

    UI <--> Local
    UI --> CDN
    UI --> APIGW --> API
    API --> PG
    API --> Redis
    API --> Search
    API --> S3
    API -- enqueue --> Redis
    Worker -- dequeue --> Redis
    Worker --> PG
    Worker --> S3
    Worker --> Mod
    Worker --> FCM
    Beat --> Worker
    Match --> PG
    Match --> Redis
    API --> IGDB
    API --> Brick
    API --> TCG
    API --> UPC
    API --> Social
    CDN --> S3
```

**Why this shape:**
- A single FastAPI monolith (modular, domain-separated internally) is enough for years of growth and is far easier for a small team to operate than microservices. The **trade matching logic** is called out as a logically distinct module (runs as both an on-demand query and a scheduled batch job) because it's the one component likely to need its own scaling path (graph algorithms over a growing "wants/haves" graph).
- All slow or bursty work (image processing/thumbnailing, moderation calls, catalog enrichment lookups, push notification fan-out, match recomputation) goes through **Celery + Redis**, never blocking the request/response cycle.
- **PostGIS** extension on Postgres handles "nearby collectors / nearby trade matches" geo queries without needing a separate geo database.
- **OpenSearch** is introduced only when Postgres full-text search (`tsvector`) stops being fast enough for collection/item search and trade-match discovery at scale — flagged as a v2 addition, not a v1 requirement.

---

## 5. Mobile App Architecture (React Native)

### 5.1 Project setup
- **React Native + TypeScript**, bootstrapped via the React Native Community CLI (bare workflow) rather than Expo managed — barcode scanning (native camera + ML Kit) and future native modules (push, biometrics) make bare workflow (or Expo with a custom dev client / prebuild) the safer long-term choice. If the team wants Expo's DX, use **Expo + prebuild (bare-ish)** so native modules remain fully accessible.
- **Navigation**: React Navigation (native-stack + bottom-tabs), deep-linking configured early (needed for shareable collection pages, trade invite links, push notification routing).
- **State/data layer**:
  - **TanStack Query (React Query)** for all server state (fetching, caching, pagination, retries) — pairs naturally with a REST backend.
  - **Zustand** (or Redux Toolkit if the team prefers more structure) for local/UI state only (camera flow state, draft trade proposals, UI toggles).
- **Offline-first local store**: SQLite via **WatermelonDB** (or `expo-sqlite` + a lightweight sync layer) for the collection catalog, so users can view/add items with no signal; a background sync reconciles with the backend when connectivity returns. Start with a simpler "optimistic mutation + queue + retry" pattern via React Query's offline mutation support before reaching for a full sync engine — only upgrade if real usage shows it's needed.
- **Forms**: `react-hook-form` + `zod` schema validation shared conceptually with backend Pydantic schemas (keep field rules in sync manually; consider generating TS types from the OpenAPI schema — see §8).
- **Camera / barcode scanning**: `react-native-vision-camera` + `vision-camera-code-scanner` (ML Kit barcode model) for on-device UPC/barcode scanning — scan result (UPC code) is sent to backend, which proxies to UPC/IGDB/BrickLink/TCG lookups server-side (keeps API keys off the device, allows caching of catalog lookups across all users).
- **Image handling**: client-side compression/resizing (`react-native-image-resizer`) before upload to keep upload sizes small on mobile data; direct-to-S3 upload via pre-signed URLs issued by the backend (avoids proxying large files through the API servers).
- **Push notifications**: `@react-native-firebase/messaging` (FCM) for both platforms — simplest cross-platform path; APNs is reachable through FCM on iOS.
- **Realtime (chat/trade negotiation, live match alerts)**: WebSocket client (native `WebSocket` or `socket.io-client` if the backend uses Socket.IO; otherwise a thin wrapper over FastAPI's native WebSocket support) with automatic reconnect + exponential backoff.
- **Testing**: Jest + React Native Testing Library for unit/component tests, **Detox** for E2E flows (add item → tag for trade → propose trade), MSW (mock service worker) or a recorded-fixtures approach for mocking the API in tests.
- **Code quality**: ESLint + Prettier + TypeScript strict mode, Reanimated/Gesture Handler for the shelf/display-case drag-and-drop customization UI (this feature is performance-sensitive; prototype it early, see Phase 1 usability note).

### 5.2 App module structure (feature-based, not type-based)
```
src/
  app/              navigation, root providers, deep-link config
  features/
    auth/
    collection/     shelf layout, item CRUD, barcode scan, catalog search
    wishlist/
    trades/         proposals, counteroffers, trade chain visualization
    feed/           posts, comments, reactions, stories
    groups/
    events/
    profile/        badges, trust score, ratings
    notifications/
  shared/
    api/            generated API client + React Query hooks
    components/     design-system component library
    offline/        local DB models, sync queue
    utils/
```

---

## 6. Backend Architecture (Python)

### 6.1 Framework & structure
- **FastAPI** (async, Pydantic v2 for validation/serialization, automatic OpenAPI schema generation — directly useful for generating the mobile TS client). Uvicorn/Gunicorn with Uvicorn workers in production.
- **Modular monolith** organized by domain, each module owning its own routers, services, and Pydantic schemas, sharing one Postgres database via SQLAlchemy models:
```
backend/
  app/
    core/            config, security, dependencies, exceptions
    db/              SQLAlchemy session, Alembic migrations
    modules/
      auth/          signup/login, OAuth (Apple/Google), JWT issuance
      users/         profiles, trust scores, follows
      catalog/       external catalog integration (IGDB/BrickLink/TCG/UPC), caching
      collection/    items, photos, conditions, shelf layouts, stats
      wishlist/      wants, "open to trade" tags
      matching/      graph-based match & trade-chain detection
      trades/        proposals, counteroffers, trade records, history
      trust_safety/  verification, reports, flags, moderation queue
      social/        posts, comments, reactions, groups, events
      notifications/ push + in-app notification delivery
      badges/        milestones, achievements
    workers/         Celery tasks (image processing, catalog sync, matching batch, notification fan-out)
    main.py
  tests/
  alembic/
```
- **ORM/migrations**: SQLAlchemy 2.0 (async engine) + **Alembic** for versioned schema migrations — every schema change ships as a migration, never a manual `ALTER TABLE`.
- **Background jobs**: **Celery** with **Redis** as broker/result backend. Tasks: thumbnail generation, external catalog metadata fetch/cache refresh, trade-match recomputation, moderation API calls on uploaded photos, push notification fan-out, digest emails.
- **Caching**: Redis for (a) hot-path caching of catalog lookups (IGDB/BrickLink responses, keyed by UPC/ID, TTL'd), (b) session/rate-limit counters, (c) pub/sub for WebSocket fan-out across multiple API server instances.
- **Realtime**: FastAPI's native WebSocket endpoints for trade-chat and live match notifications; Redis pub/sub used to broadcast across horizontally-scaled app instances.
- **Auth**: JWT access tokens (short-lived) + refresh tokens (rotated, stored hashed), OAuth2 "Sign in with Apple" (mandatory on iOS if other social logins are offered) and "Sign in with Google". Password-based signup optional fallback. `passlib`/`argon2` for any stored credentials.
- **Validation boundary**: Pydantic schemas are the only way data crosses the API boundary — never expose SQLAlchemy models directly in responses.

### 6.2 External integrations (the "catalog layer")
A single internal `catalog` module abstracts over all third-party sources so the rest of the app doesn't care which API a given item came from:
- **IGDB** (video games) — OAuth via Twitch, rate-limited; cache aggressively.
- **BrickLink / Rebrickable** (LEGO sets/parts) — set completion %, part lookups.
- **TCG price APIs** (e.g., TCGPlayer-style) — card identification + market value estimates.
- **Generic UPC/barcode lookup** (e.g., UPCItemDB or similar) — fallback for toys/figurines/retro tech not covered by a specialty API.
- Each integration implements a common `CatalogProvider` interface (`search(query)`, `lookup(external_id)`, `by_barcode(upc)`), with results normalized into Hoardr's own `catalog_items` table (cached + periodically refreshed by Celery Beat), so matching/search/stats never hit third-party rate limits directly.

### 6.3 Trade matching engine (the novel part)
- Model "haves open to trade" and "wants" as a bipartite/directed graph: edge from user A → item category/catalog entry they want; A's inventory lists items they'll trade.
- **Direct match**: straightforward query — "who wants an item I have, and has an item I want."
- **Multi-party trade chains**: modeled as cycle detection in a directed graph where node = user, edge (A→B) = "B has something A wants, and A has something to offer that's part of a cycle back to B eventually." Use `networkx` (or a hand-rolled Johnson's algorithm / Tarjan's SCC + cycle search) for a **nightly/periodic batch job** (Celery Beat) that recomputes candidate chains per active region/interest group, rather than a real-time graph traversal on every write — this bounds cost as the graph grows. Surface results as "suggested trade chains" notifications.
- Start simple (v1: direct matches + 2-party suggestions only), add 3+ party chain detection in v2 once direct-match volume validates demand — this is explicitly sequenced in the roadmap (§11) because it's the highest algorithmic complexity feature in the product.

### 6.4 Trust & safety services
- Verified trade history + aggregate rating stored per user (immutable append-only `trade_ratings` table, score is a derived/materialized aggregate recomputed on write).
- Photo-proof requirement enforced at the API layer for certain trade-completion steps (flag on trade record requiring a photo attachment before marked complete).
- **Automated image moderation**: every uploaded photo passes through a moderation API (e.g., AWS Rekognition Moderation or similar) via a Celery task before being shown publicly; flagged images go to a human moderation queue.
- **Reporting/flagging**: `reports` table (reporter, target type [user/item/post/trade], reason, status), feeding an internal admin moderation dashboard (simple internal-only React/Next.js or even Django-admin-style tool — can be minimal for v1).
- **Local-first meetup safety**: suggested public meetup locations via a static curated list + geo-search (PostGIS) against a `safe_meetup_locations` table, seeded manually per launch city, later crowdsourced.

---

## 7. Data Model (PostgreSQL)

Core entities (simplified — full column lists live in the Alembic migration history, not here):

```mermaid
erDiagram
    USERS ||--o{ COLLECTIONS : owns
    USERS ||--o{ FOLLOWS : "follows/followed_by"
    USERS ||--o{ USER_BADGES : earns
    USERS ||--o{ REPORTS : files
    COLLECTIONS ||--o{ ITEMS : contains
    ITEMS ||--o{ ITEM_PHOTOS : has
    ITEMS }o--|| CATALOG_ITEMS : references
    ITEMS ||--o| WISHLIST_ENTRIES : "tagged as wanted"
    ITEMS ||--o| TRADE_LISTINGS : "tagged open-to-trade"
    USERS ||--o{ WISHLIST_ENTRIES : wants
    TRADE_LISTINGS ||--o{ TRADE_OFFER_ITEMS : "offered in"
    TRADE_OFFERS ||--o{ TRADE_OFFER_ITEMS : includes
    TRADE_OFFERS ||--o{ TRADE_OFFERS : "counteroffer_of"
    TRADE_OFFERS ||--o| TRADES : "accepted into"
    TRADE_CHAINS ||--o{ TRADES : "composed of"
    TRADES ||--o{ TRADE_RATINGS : generates
    USERS ||--o{ POSTS : authors
    POSTS ||--o{ COMMENTS : has
    POSTS ||--o{ REACTIONS : has
    USERS ||--o{ GROUP_MEMBERSHIPS : joins
    GROUPS ||--o{ GROUP_MEMBERSHIPS : has
    GROUPS ||--o{ EVENTS : hosts
```

**Key tables (annotated):**

| Table | Notes |
|---|---|
| `users` | id, email, auth_provider, display_name, avatar, bio, trust_score (materialized), location (PostGIS `geography`), created_at |
| `collections` | id, user_id, name, layout_json (shelf/display-case arrangement), visibility |
| `items` | id, collection_id, catalog_item_id (nullable FK), title, condition_grade enum (sealed/mint/loose/signed/etc.), notes, estimated_value, is_open_to_trade, created_at |
| `item_photos` | id, item_id, s3_key, moderation_status enum, is_ownership_proof bool |
| `catalog_items` | id, source enum (igdb/bricklink/tcg/upc/manual), external_id, name, metadata_json, cached_at — the normalized third-party catalog cache |
| `wishlist_entries` | id, user_id, catalog_item_id (or free-text for unlisted items), priority |
| `trade_offers` | id, proposer_id, recipient_id, status enum (pending/countered/accepted/declined/expired), parent_offer_id (self-FK for counteroffers), created_at |
| `trade_offer_items` | id, trade_offer_id, item_id, direction enum (offered/requested) |
| `trades` | id, trade_offer_id (nullable if part of a chain), trade_chain_id (nullable), status enum, completed_at, proof_photo_required bool |
| `trade_chains` | id, status, detected_at — groups 3+ linked `trades` rows that must complete together |
| `trade_ratings` | id, trade_id, rater_id, ratee_id, score, comment, created_at |
| `reports` | id, reporter_id, target_type, target_id, reason, status enum, resolved_by, resolved_at |
| `follows` | follower_id, followee_id, created_at (composite PK) |
| `posts`, `comments`, `reactions` | standard social-feed shape; `posts.item_id` nullable FK to link "story about a find" to the actual item |
| `groups`, `group_memberships`, `events` | interest-based communities + meetup/convention events |
| `badges`, `user_badges` | milestone definitions + earned records |
| `notifications` | id, user_id, type, payload_json, read_at, created_at |
| `safe_meetup_locations` | id, name, location (PostGIS), verified bool |

**Indexing notes**: GIN index on `items` full-text search columns (title/notes) for v1 search; GiST/PostGIS index on `users.location` and `safe_meetup_locations.location` for proximity queries; composite index on `trade_offer_items(trade_offer_id, direction)`; partial index on `items(is_open_to_trade)` since trade-eligible items are a small, frequently-queried subset.

---

## 8. API Design

- **REST** over JSON as the primary API style (simplest to consume from React Native, best tooling, easiest to reason about for CRUD-heavy domains like collections). Reserve **WebSocket** endpoints specifically for trade chat and live notification push.
- FastAPI auto-generates an **OpenAPI 3 schema** — use `openapi-typescript` (or similar) in CI to generate a typed TS client/hooks for the React Native app automatically on every backend schema change, eliminating hand-written API client drift.
- Versioned under `/api/v1/...` from day one.
- Consistent envelope: pagination via cursor (not offset, for feed/infinite-scroll endpoints), standard error shape (`{error: {code, message, details}}`), idempotency keys on trade-proposal/accept endpoints (prevents double-accept race conditions from flaky mobile networks).
- Representative endpoint groups:
  - `POST /auth/oauth/{provider}`, `POST /auth/refresh`
  - `GET/POST /collections`, `GET/POST/PATCH/DELETE /collections/{id}/items`
  - `POST /catalog/scan` (barcode → normalized catalog match), `GET /catalog/search`
  - `POST /wishlist`, `GET /matches/suggested`
  - `POST /trades/offers`, `POST /trades/offers/{id}/counter`, `POST /trades/offers/{id}/accept`
  - `GET /trade-chains/suggested`
  - `POST /reports`, `GET /admin/moderation/queue` (internal-only)
  - `GET /feed`, `POST /posts`, `POST /posts/{id}/comments`
  - `WS /ws/trades/{trade_id}` (chat), `WS /ws/notifications`
- Rate limiting at the API Gateway layer (per-user and per-IP) plus stricter limits on write-heavy/abuse-prone endpoints (reports, trade proposals, photo uploads).

---

## 9. Infrastructure & DevOps

### 9.1 Environments
- `dev` (local via Docker Compose: Postgres, Redis, API, worker, Mailhog for email testing), `staging` (mirrors prod, used for QA + TestFlight/Play internal testing builds), `production`.

### 9.2 Hosting (start simple, scale when needed)
- **Compute**: Containerized FastAPI app + Celery workers deployed on a managed container platform — **AWS ECS Fargate** or **Google Cloud Run** recommended over Kubernetes for v1 (far less operational overhead for a small team; revisit EKS/GKE only if/when multi-service scaling demands it).
- **Database**: Managed Postgres (**AWS RDS** or **GCP Cloud SQL**) with PostGIS extension enabled, automated backups, read replica introduced when read load justifies it.
- **Redis**: Managed (AWS ElastiCache / GCP Memorystore).
- **Object storage + CDN**: S3 (or Cloudflare R2 for lower egress cost) + CloudFront (or Cloudflare) for item photos and shelf backgrounds; pre-signed upload URLs issued by backend.
- **Search** (when needed, v2): managed OpenSearch service.
- **Secrets management**: AWS Secrets Manager / GCP Secret Manager — never in env files committed to source control.

### 9.3 CI/CD
- **GitHub Actions** pipelines:
  - Backend: lint (ruff) → type-check (mypy) → unit/integration tests (pytest, against ephemeral Postgres via service container) → build Docker image → push to registry → deploy to staging → (manual approval) → deploy to production. Alembic migrations run as an explicit pre-deploy step, never implicitly on app boot.
  - Mobile: lint/type-check → unit tests (Jest) → build via **EAS Build** (Expo Application Services, works even in bare workflow) or Fastlane-driven native builds → auto-submit to TestFlight (internal testing) and Play internal testing track on merge to `main`; full store submission remains a manual, deliberate step.
- **Infrastructure as Code**: Terraform for all cloud resources (VPC, ECS/Cloud Run services, RDS, ElastiCache, S3 buckets, IAM roles) — environments as Terraform workspaces, reviewed via PR.

### 9.4 Observability
- **Error tracking**: Sentry for both backend and React Native (crash reporting, release health).
- **Metrics/APM**: Prometheus + Grafana (self-hosted or managed, e.g., Grafana Cloud) or Datadog if budget allows — track API latency/error rate per endpoint, Celery queue depth/task duration, DB connection pool saturation.
- **Logging**: structured JSON logs from the API/workers shipped to CloudWatch Logs / GCP Logging (or an ELK stack if self-hosting), correlation IDs threaded through request → task chains for traceability.
- **Alerting**: on-call alerting (PagerDuty/Opsgenie or simple Slack+Grafana alerting for early stage) on error-rate spikes, queue backlogs, DB CPU/connections, and moderation-queue backlog (trust & safety SLA).

### 9.5 Security baseline
- TLS everywhere (gateway-terminated), HSTS.
- Rate limiting + basic WAF rules at the gateway/CDN layer (bot/abuse protection on signup, trade-proposal, and reporting endpoints).
- Dependency scanning (Dependabot/Renovate) + container image scanning in CI.
- Principle of least privilege IAM roles per service (API role can't touch resources only workers need, etc.).
- Regular backup restore drills for Postgres; point-in-time recovery enabled.
- Pen test pass before public (non-beta) launch.

---

## 10. QA & Testing Strategy

| Layer | Tooling | What it covers |
|---|---|---|
| Backend unit | pytest | Service/business logic (matching algorithm, trust score calc, catalog normalization) |
| Backend integration | pytest + ephemeral Postgres/Redis (Docker service containers) | API endpoints, DB transactions, Celery task behavior |
| Contract | OpenAPI schema diff in CI | Prevents breaking changes to the mobile client contract going unnoticed |
| Mobile unit | Jest + RNTL | Components, hooks, state logic |
| Mobile E2E | Detox | Critical flows: signup → add item via scan → tag for trade → propose trade → accept → rate |
| Load/perf | k6 or Locust | Trade-matching batch job under growing graph size; feed pagination under load |
| Security | OWASP ZAP baseline scan in CI + manual pen test pre-launch | Auth flows, IDOR checks on trade/item endpoints (critical: ensure users can't view/modify other users' private collections or trade offers) |
| Manual QA | Staging + TestFlight/Play internal track | Exploratory testing each release, device-matrix spot checks (common iOS/Android versions + screen sizes) |

Special attention: **authorization checks** on every trade and collection endpoint (a classic IDOR risk — must verify the requesting user actually owns/participates in the resource) should have dedicated automated test coverage, not just manual QA.

---

## 11. Delivery Roadmap

**Phase 0–1 (Weeks 1–6): Discovery + Design** — personas, journeys, wireframes, design system, clickable prototype, usability test on trade-chain UX and shelf customization.

**Phase 2 (Weeks 5–14, overlapping): Foundations**
- Backend: auth (incl. Apple/Google sign-in), user profiles, collections/items CRUD, catalog module (UPC lookup + one specialty API, e.g., IGDB, to start), photo upload pipeline (S3 + moderation), base infra (Terraform, CI/CD, staging env).
- Mobile: app shell/navigation, auth flow, collection showcase (basic list/grid view first, shelf customization as fast-follow), barcode scanning, item CRUD, offline cache for own collection.
- **Milestone: closed alpha** — small group can sign up, build a real collection, scan items.

**Phase 3 (Weeks 12–18): Social layer MVP**
- Follows, feed, posts/comments/reactions, basic profile/trust display (no score yet, just trade history list).
- Remaining catalog integrations (BrickLink/Rebrickable, TCG APIs).

**Phase 4 (Weeks 16–24): Trading core**
- Wishlist + "open to trade" tagging, direct-match suggestions (no multi-party chains yet), trade proposal/counteroffer flow, trade completion + photo-proof requirement, ratings.
- Trust & safety baseline: reporting/flagging, moderation queue, admin tool.
- **Milestone: closed beta** (TestFlight + Play internal) — real trades happening among a controlled cohort, in one or two launch cities (enables manual-seeded `safe_meetup_locations`).

**Phase 5 (Weeks 22–28): Harden for public launch**
- Load testing, security pen test, app store listing assets, privacy policy/data-safety forms, onboarding polish, push notifications, Sentry/metrics dashboards finalized, on-call runbooks.
- **Milestone: public launch** (App Store + Play Store, phased rollout).

**Phase 6 (Post-launch, v2): Growth & advanced matching**
- Multi-party trade chain detection (§6.3), groups/events, badges/milestones, shareable collection pages (web-viewable public links), collector challenges, local game shop/convention partnerships, OpenSearch-backed discovery if v1 Postgres search is no longer sufficient.

---

## 12. Team & Roles (indicative, to flex with budget)

- 1 Product Manager
- 1 UX/UI Designer
- 2 React Native engineers
- 2–3 Backend (Python) engineers
- 1 DevOps/SRE (part-time acceptable at MVP stage, using managed services to minimize ops load)
- 1 QA engineer (can start part-time, ramps for beta)
- 1 Trust & safety / community moderator (part-time pre-launch, full-time at public launch)
- Fractional: data/algorithms person for the trade-matching engine once v2 multi-party chains are prioritized

---

## 13. Key Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Multi-party trade chains are confusing/low-trust for users | Validate with Phase 1 usability testing before building; ship v1 with direct matches only |
| Third-party catalog APIs (IGDB/BrickLink/TCG) rate-limit or change terms | Internal normalized `catalog_items` cache decouples the app from any single provider; swappable `CatalogProvider` interface |
| Trust & safety failures (fraud, no-show trades, inappropriate photos) damage reputation early | Photo moderation + reporting pipeline shipped in Phase 4, before public beta; phased city-by-city rollout to keep moderation load manageable |
| Regulatory exposure from payments/trading | v1 explicitly excludes cash/payments — item-for-item only; revisit with legal counsel before ever adding currency |
| App store rejection (UGC moderation requirements) | Ensure reporting/blocking mechanisms exist before submission — both Apple and Google require this for UGC apps |
| Shelf/display-case customization UI underperforms on low-end Android devices | Prototype and profile early (Phase 1/2) with Reanimated; have a simpler fallback grid layout ready |
| Trade-matching batch job cost grows superlinearly with graph size | Start with scheduled batch (not real-time) recomputation, scoped per region/interest group, not globally |

---

## 14. Summary: Tech Stack

| Layer | Choice |
|---|---|
| Mobile | React Native + TypeScript, React Navigation, TanStack Query, Zustand, WatermelonDB/SQLite, Vision Camera + ML Kit |
| Backend API | Python, FastAPI, Pydantic v2, SQLAlchemy 2.0 (async), Alembic |
| Background jobs | Celery + Redis |
| Database | PostgreSQL (+ PostGIS) |
| Search (v2) | OpenSearch |
| Object storage | S3 / Cloudflare R2 + CDN |
| Realtime | FastAPI WebSockets + Redis pub/sub |
| Push notifications | Firebase Cloud Messaging |
| Auth | JWT + OAuth (Sign in with Apple/Google) |
| Infra | Docker, AWS ECS Fargate (or Cloud Run), Terraform, RDS/Cloud SQL |
| CI/CD | GitHub Actions, EAS Build/Fastlane |
| Observability | Sentry, Prometheus/Grafana (or Datadog), structured logging |
