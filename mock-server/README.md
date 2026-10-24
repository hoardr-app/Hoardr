# Hoardr mock server

A throwaway stand-in for the real Python/FastAPI backend, used only so mobile development isn't blocked on backend availability. See `docs/FRONTEND_PLAN.md` §1.5 in the project root for the full rationale.

**This is not production code.** No real auth, no persistence (data resets on every restart), no input hardening beyond basic shape checks.

## Running it

```bash
cd mock-server
npm install
npm run dev     # nodemon, restarts on file changes
```

Serves on `http://localhost:4000`. Health check: `GET /health`.

Demo account seeded on boot: `demo@hoardr.app` / `password123`, with four collections: "LEGO Star Wars", "Nintendo Switch Games", "Pokémon Cards" (has "Pokémon" and "Rarity" tag categories and tagged cards, for trying grouping/sorting) — all public, tradeable, physical — and "Steam Library" (private, not tradeable, digital, items without a condition). Newly signed-up users start with no collections.

Demo barcodes the catalog knows (also printed on startup): `0045496590741` (Zelda TotK), `5702017415498` (LEGO X-Wing), `0820650850813` (Pokémon ETB), `0045557340018` (Funko Vader). Any other code returns 404 → the app offers manual entry. You can type these into the scanner screen's manual field on an emulator.

Google/Apple sign-in (`POST /auth/oauth/{provider}`): the mock does **not** verify identity tokens — it just reads the JWT claims (if any) to map the same account to the same mock user. The real backend must verify them against Google's/Apple's JWKS.

Client ids (offline writes): the create endpoints for collections, items, tag categories and tag values accept an optional client-generated UUID `id`. Repeating a create with an id that already exists for the same user returns the existing resource (200) instead of creating a duplicate — the app relies on this to retry safely after a lost response. An id owned by someone else is a 409 `id_conflict`.

Photos: `/mock-s3/*` (outside `/api/v1`) stands in for S3/R2 + CDN. `POST /items/{id}/photos/upload-url` hands out a pre-signed-style URL there; the app PUTs the JPEG straight to it, then attaches the key. Uploaded photos are held in memory and go `pending` → `approved` after ~3s to simulate the async moderation worker.

## Social layer (Phase B)

Seeded on boot, all with password `password123`: `mira@hoardr.app` (Mira K., LEGO), `jonas@hoardr.app` (Jonas P., Pokémon), `ana@hoardr.app` (Ana R., retro games, ~25 posts so the "everyone" feed spans more than one page), `sam@hoardr.app` (Sam T., no posts, nobody follows them — for trying search and a first follow). The demo user follows Mira and Jonas, is followed by Jonas and Ana, has a post about the X-Wing with a reaction and comments, a few unread notifications, and two completed trades in their history.

- **Visibility**: other users' **public** collections, their items and tag categories can be read through the same `GET /collections/{id}…` / `GET /items/{id}` routes (others only see approved photos); all writes stay owner-only. Private collections are 404 to everyone else.
- **Pagination**: list endpoints return `{ data, nextCursor }`; pass `?cursor=<nextCursor>&limit=` (1–50, default 20). The mock's cursor is just an encoded offset — the real backend should use keyset cursors so pages don't shift when new posts arrive.
- **Avatars and post photos** use the same pre-signed upload flow as item photos (`POST /me/avatar/upload-url`, `POST /posts/photos/upload-url`) and the same simulated moderation.
- **Notifications** are created for reactions (one per user per post; changing the reaction updates it), comments and new followers — never for your own actions. Undoing the action (unreact, unfollow, deleting the comment) withdraws the notification.

### Push notifications (Firebase Cloud Messaging)
Firebase is used **only** to deliver pushes — never as a database. Without configuration, pushes are just logged (`[push] not configured — …`). To send real ones to registered devices (`POST /devices`), point `FIREBASE_SERVICE_ACCOUNT` at the service-account key from Firebase console → Project settings → Service accounts. Keep that file **outside the repo**:

```bash
# Git Bash
FIREBASE_SERVICE_ACCOUNT=/c/Users/<you>/secrets/hoardr-firebase-admin.json npm run dev
# PowerShell
$env:FIREBASE_SERVICE_ACCOUNT='C:\Users\<you>\secrets\hoardr-firebase-admin.json'; npm run dev
```

The push carries `data.link` (e.g. `hoardr://posts/{id}`) for tap-to-open, and `data.notificationId`.

### Triggering notifications with one device (dev only, not part of the contract)
`POST /dev/simulate` makes a seeded user interact with you:

```bash
curl -X POST localhost:4000/dev/simulate -H "Content-Type: application/json" -d '{"action":"comment"}'
```

Body: `action` (`react` | `comment` | `follow`, required); optional `target` (email, default `demo@hoardr.app`), `actor` (email, default a random other user), `postId` (default the target's latest post), `reaction`, `text`. Repeating it always produces a fresh notification.

From the React Native app:
- iOS Simulator: `http://localhost:4000`
- Android Emulator: `http://10.0.2.2:4000` (the emulator's alias for the host machine's localhost)
- Physical device: your machine's LAN IP, e.g. `http://192.168.x.x:4000` (same Wi-Fi network)

The app picks the right one automatically via `src/shared/config/env.ts` — override with the `API_BASE_URL` env var if needed.

## Contract

`openapi.yaml` in this folder is the source of truth for every request/response shape this server implements. The app's TypeScript types are generated from it:

```bash
# from the repo root
npm run api:codegen
```

## How to retire this once the real backend exists

1. Stand up the FastAPI backend per `ARCHITECTURE.md`, implementing the same routes described in `openapi.yaml` (the architecture doc's §8 API Design was written to match).
2. Change `npm run api:codegen` (repo root `package.json`) to point at the real backend's live `/openapi.json` instead of `mock-server/openapi.yaml`, and regenerate.
3. Point `API_BASE_URL` (see `src/shared/config/env.ts`) at the real backend.
4. Delete this entire `mock-server/` folder and remove its reference from the root `package.json` dev scripts.

If the real backend's contract matches this one, steps 2–3 require zero changes to app code — that compatibility is the entire point of designing this as a contract-first mock rather than ad-hoc fixtures.
