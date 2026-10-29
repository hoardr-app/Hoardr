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

Demo barcodes the catalog knows (also printed on startup): `0045496590741` (Zelda TotK), `5702017415498` (LEGO X-Wing), `0820650850813` (Pokémon ETB), `0045557340018` (Funko Vader). Any other code returns 404 → the app offers manual entry. The catalog (`src/data/catalogSeed.js`) also has a few dozen search-only entries for `GET /catalog/search`. You can type these into the scanner screen's manual field on an emulator.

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

Body: `action` (`react` | `comment` | `follow`, required); optional `target` (email, default `demo@hoardr.app`), `actor` (email, default a random other user), `postId` (default the target's latest post), `reaction`, `text`. Repeating it always produces a fresh notification. The trading actions below use the same endpoint.

## Trading (Phase C)

Code: `src/trading.js` (catalog search, wishlist, tradeable items, matches, trades), `src/matching.js` (fuzzy matching), `src/safety.js` (reports, blocks), `src/blocking.js`, `src/reputation.js` (ratings + trade history); seeds in `src/data/tradingSeed.js` and the catalog in `src/data/catalogSeed.js`.

- **Answers are from the caller's side**: a trade has `youGive` / `youGet`, `turn: you | partner`, `allowedActions` (exactly the buttons to show), `needsYou`. One resource covers the whole lifecycle: `proposed` (offer + counteroffers as `versions[]`) → `accepted` → `completed`, or `declined` / `withdrawn` / `expired` / `cancelled`.
- **Terms are snapshots**: each version stores the items as they were when proposed; `isAvailable` (can still be traded) and `isChanged` (owner edited title/condition since) are live.
- **Accepting names the version** (`versionId`); stale → 409 `offer_changed`. Accepting **locks** the items (`Item.activeTradeId`, owner-only): no delete, move, taking off trade, or making the collection private/untradeable (409 `item_in_trade`), and every other open offer containing them expires (`closedReason: items_unavailable`). Open offers also expire 14 days after their latest version (checked lazily on each trading request — the real backend should run a scheduled job).
- **Completion**: each side uploads a proof photo (`POST /trades/{id}/proof-photos/upload-url` → PUT → `POST /trades/{id}/confirm-received`). When both have confirmed, the items each side gave are deleted from their collections (photos are kept for the trade history). Cancel (with a reason) is possible until you've confirmed yourself. Then one rating each (1–5 + comment); profiles show `ratingAverage` / `ratingCount` / `completedTradeCount`.
- **Matching** (wishlist ↔ items open to trade, `GET /matches/suggested`, `matchCount`, `match_found` notifications): same catalog entry, or trigram title similarity ≥ 0.5 — the average of Jaccard similarity and how much of the want's trigrams appear in the item title, case/accent/punctuation-insensitive. Two *different* catalog entries never match. The real backend should do this with Postgres `pg_trgm` (`similarity` / `word_similarity`, GIN index). `GET /catalog/search` uses the same scoring with a 0.3 threshold.
- **Blocking**: if someone blocks you, they (and their posts) are 404 for you; either way, each disappears from the other's feed, comments, search, follower lists, notifications and matches, follows are removed, open offers between you expire silently (`closedReason: blocked`), and new follows/offers are 409 `blocked`. Accepted trades carry on.
- **Reports** (`POST /reports`) are only logged here (`[report] …`); the real backend feeds a moderation queue.
- **Wishlists are public** (`GET /users/{id}/wishlist`); on someone else's list, `matchCount` counts *your* items that match.

**Seeded for the demo user**: wants (Millennium Falcon, Blastoise Base Set, the Obsidian Flames ETB from the catalog, Chrono Trigger, Super Metroid), so `GET /matches/suggested` has mutual matches with Jonas, Sam and Mira (catalog and fuzzy-title ones) and a one-sided one with Ana. Trades: Jonas's offer with **three versions, your turn**; your offer to Mira, **waiting**; an **accepted** trade with Ana where Ana already confirmed with a photo (your Zelda is locked); a trade **declined** by Sam; a **completed** trade with Mira that Mira rated and you haven't. Ratings exist on the older history too.

### Playing the other side (dev only)
`POST /dev/simulate` with `action`:

| action | the simulated user… |
|---|---|
| `trade_propose` | proposes a trade to `target` (one of their items for one of the target's) |
| `trade_counter` | counters an offer where it's their turn (asks for one more item) |
| `trade_accept` / `trade_decline` | accepts / declines an offer where it's their turn |
| `trade_withdraw` | withdraws their own open offer |
| `trade_confirm` | confirms receipt on an accepted trade (with a placeholder proof photo) |
| `trade_cancel` | cancels an accepted trade they haven't confirmed (`text` = reason) |
| `trade_rate` | rates a completed trade (`score`, `text` optional) |
| `match` | lists an item matching one of `target`'s wants → `match_found` |

Optional: `target` (default the demo user), `actor` (the other participant; default: whoever the most recently updated eligible trade is with), `tradeId`. For example, after proposing a trade to Jonas in the app:

```bash
curl -X POST localhost:4000/dev/simulate -H "Content-Type: application/json" -d '{"action":"trade_counter","actor":"jonas@hoardr.app"}'
```

## Growth (Phase D): badges, groups, events, share links

Code: `src/badges.js`, `src/groups.js` (groups + events), `src/sharing.js`; seeds in `src/data/growthSeed.js`.

- **Badges** (`GET /users/{id}/badges`): ten server-defined milestones (`BADGES` in `badges.js` — items, posts, followers, trades, a 5★ rating, joining a group, RSVPing). Your own list has every badge with `progress`; other people's only what they've earned. The mock re-checks every user after each successful write and awards what's newly reached, with a `badge_earned` notification (whose actor is you; link `hoardr://badges/{id}`). Earned badges stay earned.
- **Groups** are all public: anyone can read and join; members post (`POST /posts` with `groupId`) and plan events; only the owner edits or deletes (403 otherwise) and the owner can't leave (409 `owner_cannot_leave`). Group posts are kept out of `GET /feed` (they're on the author's profile and in `GET /groups/{id}/posts`).
- **Events** belong to a group: `upcoming` (not ended — `endsAt`, or `startsAt` when there's no end) soonest first, `past` most recent first. Creating one marks you going and notifies the other members (`event_created`). RSVP is members only (409 `not_a_member`), not for ended events (409 `event_ended`); leaving a group drops your RSVPs. Everyone going gets one `event_reminder` when the event is less than a day away (checked every minute and at startup — the real backend would run a scheduled job). Its creator or the group owner can edit / delete it (`canEdit`).
- **Share links**: `POST /collections/{id}/share-link` (public collections only, one link each), `DELETE` revokes; making the collection private or deleting it revokes too. The owner sees it as `Collection.shareLink`. Links look like `https://hoardr.app/c/<token>` (`SHARE_BASE_URL` to change); in the app `GET /share/{token}` resolves them. There's no web page or verified App Link behind that URL — use `hoardr://share/<token>` to try it. Seeded: `hoardr://share/demo-mira-ucs` (Mira's UCS LEGO).
- **Blocking** hides the blocked user's group posts, memberships, events and RSVPs from you (and yours from them). Groups and events can be reported (`targetType: group | event`).

**Seeded for the demo user**: a member of **LEGO Star Wars Fans** (Mira's; build night *tomorrow*, a swap meet in 12 days, a past swap — going to none of them), not in **Retro Game Hunters** (Ana's) or **Pokémon TCG Traders** (Jonas's). Badges: *First find*, *Show and tell*, *First trade*, *Joiner* and others already earned; *Shelf starter* is one item away (9/10) and *See you there* one RSVP away.

`/dev/simulate` actions:

| action | what happens |
|---|---|
| `group_post` | another member posts in a group `target` is in (`text`, `groupId` optional) |
| `event_create` | another member plans an event in a group `target` is in → `event_created` |
| `event_reminder` | sends (again) the "starts soon" reminder for `target`'s next event they're going to (`eventId` optional) |
| `group_join` | someone joins a group `target` owns (`groupId` / `actor` optional) |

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
