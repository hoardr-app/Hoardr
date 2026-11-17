# Hoardr — Frontend (React Native) Implementation Plan

Scope: the mobile app only (`C:\Users\ritti\AndroidStudioProjects\HoardrApp`). This plan picks up where the top-level architecture doc leaves off (see its §5 "Mobile App Architecture") and turns it into an ordered, buildable sequence of work — from the current empty scaffold to a beta-ready app.

## 0. Current state (baseline)

**§1 Foundations is implemented** (as of the commit following `abaf1f4`):
- React Native 0.88 + TypeScript scaffold, Node 24 toolchain.
- Native module wiring (§1.1): Reanimated Babel plugin, `GestureHandlerRootView`, Android `CAMERA` permission + features, iOS `NSCameraUsageDescription`. Firebase (push notifications only) is set up for Android — Firebase project `hoardr-c7d84`, app ID `com.hoardr.app`, `google-services.json` gitignored; iOS's `GoogleService-Info.plist` is still missing. See §1.1.
- `src/{app,features,shared}` folder structure (§1.2) in place; root `App.tsx`/`index.js` now just register `src/app/App.tsx`.
- Path aliases (§1.3): `@app/*`, `@features/*`, `@shared/*` via `babel-plugin-module-resolver` + `tsconfig.json` paths.
- Design system (§1.4) started with placeholder tokens (swap for real Figma tokens once Phase 1 design lands): `ThemeProvider`, and primitives `Text`, `Button`, `Card`, `TextField`, `PlaceholderScreen` in `shared/components`.
- API client layer + **mock server** (§1.5 / §1.5a): see that section — this is the part most likely to need revisiting as the real backend comes online.
- Local persistence (§1.6): React Query cache persisted to AsyncStorage (read-cache only, no offline write queue yet — unchanged from the original plan's scope cut).
- Navigation shell (§1.7): `RootNavigator` (auth-hydration splash → `AuthNavigator` or `MainTabNavigator`), deep-link scheme `hoardr://` configured, 5 tabs wired to feature screens (Collection is functional against the mock server; Feed/Discover/Trades are placeholders; Profile has a working sign-out).
- Auth (`features/auth`): login/signup screens (React Hook Form + Zod), session persisted in `react-native-keychain`, 401 anywhere triggers auto sign-out.
- Collection (`features/collection`): list view wired end-to-end to the mock server (loading/error/empty states).
- Tests: `tsc --noEmit`, `eslint .`, and `jest` (component test + a full-app smoke test) all pass clean. Jest needed extra setup for RN 0.88 — see `jest.config.js`/`jest.setup.js` comments if adding a library that fails to parse under Jest (ESM transform allowlist) or needs a native-module mock.

**Known extra peer dependencies discovered while verifying the Android build** (not in the original plan, needed because the installed library majors moved fast): `react-native-worklets` (Reanimated 4 split its runtime out), `react-native-nitro-modules` + `react-native-nitro-image` (VisionCamera 5 runs on Nitro Modules). All three are now in `package.json`.

**`cd android && ./gradlew assembleDebug` verified working** (produces `android/app/build/outputs/apk/debug/app-debug.apk`) after fixing the Windows long-path issue described in §1.1 — read that note before touching native build config again. Verified for the `x86_64` ABI only (`-PreactNativeArchitectures=x86_64`, matching a typical emulator) to keep build time reasonable; the other ABIs (`armeabi-v7a`, `arm64-v8a`, `x86`) should build the same way but haven't been individually re-verified since the path fix.

**✅ Milestone 1 (Foundations) is fully verified end-to-end on Android**: `npm run mock-server` + `npm run android`, app installs, launches, logs in with the seeded demo account, and shows the real seeded items in the Collection tab, all against the mock server. One more fix was needed to get there:
- **Metro bundling error**: `"export namespace" should be first transformed by @babel/plugin-transform-export-namespace-from`, shown as a 500 from Metro's bundle endpoint (port 8081 — easy to mistake for the mock server on port 4000, which is a separate thing entirely; see the glossary note below if that distinction is ever unclear again). Fixed by adding `@babel/plugin-transform-export-namespace-from` (the `^7.x` version, matching this project's `@babel/core@7`, not the `^8.x` latest) to `babel.config.js`. **After any babel.config.js change, Metro must be restarted with `npm start -- --reset-cache`** — it caches transformed modules and won't pick up config changes otherwise.
- iOS has still not been built/run anywhere (no Mac available) — Android is the only platform verified so far.

**Phase A (§2) is implemented** against the mock server — see "Phase A status" under §2 for what exists, what's stubbed, and what still needs real credentials/devices.

**Phase B (§2) is implemented** and was run on an Android emulator against the mock server — see "Phase B status" under §2. The one thing not yet seen working is a real push arriving (needs the Firebase service-account key on the mock server).

**Phase D (§2) is implemented** — badges, groups, events and share links, built and run against the mock server. See "Phase D status" under §2. Phase E (shelf customization, trade chains) waits for real users.

**Phase C (§2) is implemented** — the trading core: wishlist and fuzzy-matched suggestions, trade offers with counteroffers, accepting, confirming receipt with proof photos, ratings, trade notifications, and reporting / blocking — and the full trade lifecycle was run on an Android emulator against the mock server. See "Phase C status" under §2.

Not done yet: Phase E (shelf/display-case customization and trade chains — waits for real users), and Storybook/visual catalog for the design system.

### Glossary — the three dev-time processes (easy to mix up)
- **Gradle** (`./gradlew assembleDebug` / `npm run android`'s build step): compiles native Kotlin/Java/C++ into the installed `.apk`. Only needs re-running when native code/dependencies change.
- **Metro** (port 8081, started by `npm start` or automatically by `npm run android`): React Native's JS bundler/dev server. Serves the actual app JS to the installed APK and powers Fast Refresh. Needs `--reset-cache` after babel/metro config changes.
- **mock-server** (port 4000, `npm run mock-server`): our disposable stand-in backend — see §1.5a. Unrelated to the above two; only relevant to API calls the app makes.

---

## 1. Foundations (do these before any feature work)

Order matters here — each step unblocks the next, and doing them out of order causes rework (e.g. writing screens before the design system exists means re-skinning everything later).

### 1.1 Native module wiring
A few installed libraries need native-side configuration before anything using them will run:
- **Reanimated**: add `react-native-reanimated/plugin` as the **last** entry in `babel.config.js` plugins array.
- **Gesture Handler**: wrap the app root in `GestureHandlerRootView` (in `index.js` or at the top of `App.tsx`).
- **Vision Camera**: add `NSCameraUsageDescription` (iOS `Info.plist`) and `android.permission.CAMERA` (Android `AndroidManifest.xml`); request runtime permission before first use.
- **Firebase — push notifications (FCM) only, never as a database or any other backend service** (no Firestore/Realtime Database/Auth/Storage; all app data goes through our own API). App ID is `com.hoardr.app` on both platforms (Firebase config files are tied to it — don't change it). Firebase project: `hoardr-c7d84`, Google Analytics off.
  - **Android (done)**: `google-services.json` → `android/app/` (gitignored — never commit; a new dev downloads it from Firebase console → Project settings → Your apps). Wired via the `com.google.gms:google-services` Gradle plugin (version pinned to what `@react-native-firebase/app` declares in its `package.json`, `sdkVersions.android.gmsGoogleServicesGradle`) and `POST_NOTIFICATIONS` in the manifest (Android 13+ also needs a runtime prompt).
  - **Server side**: sending pushes needs a Firebase **service-account key** (Project settings → Service accounts → Generate new private key). Keep it outside the repo and pass its path via an environment variable — never commit it.
  - **iOS (not done)**: needs a paid Apple Developer account to create an APNs auth key (.p8), uploaded to Firebase → Project settings → Cloud Messaging; then add an iOS app (bundle ID `com.hoardr.app`) and put `GoogleService-Info.plist` → `ios/HoardrApp/` (already gitignored).
- **Windows: CMake/ninja 260-character path limit.** Building the native Android app (Reanimated/Worklets, Vision Camera's Nitro modules, Gesture Handler's Fabric codegen) fails with `ninja: error: ... Filename longer than 260 characters` on Windows, because CMake mirrors each source file's *full absolute path* under its object directory, and that — combined with this project's path depth — overflows the legacy Windows `MAX_PATH`. **Enabling the Windows long-paths registry policy (`LongPathsEnabled=1`) was not sufficient** — the Android SDK's bundled `ninja.exe` doesn't honor it. The fix that worked: relocate just the CMake intermediate (`.cxx`) output to a short path via `externalNativeBuild.cmake.buildStagingDirectory` in `android/app/build.gradle` (already in place, Windows-only, see the comment there). If this starts failing again (e.g. after an NDK/AGP upgrade), that's the first thing to check — don't waste time back on the registry route.
- Verify with a clean `cd android && ./gradlew assembleDebug` (or `npx react-native run-android` with an emulator running) that the app builds and launches with no native crashes before writing any feature code.

### 1.2 Folder structure
Create the feature-based structure specified in the architecture doc:
```
src/
  app/              navigation, root providers, deep-link config
  features/
    auth/
    collection/
    wishlist/
    trades/
    feed/
    groups/
    events/
    profile/
    notifications/
  shared/
    api/            generated client + React Query hooks
    components/     design-system component library
    offline/        local persistence, mutation queue
    theme/          tokens, ThemeProvider
    utils/
```
Move `App.tsx` logic into `src/app/App.tsx`; `index.js` at root stays as the RN entry point and just imports from `src/app`.

### 1.3 Path aliases & lint/format baseline
- Configure TypeScript `paths` (`@app/*`, `@features/*`, `@shared/*`) in `tsconfig.json` + matching Babel module-resolver plugin so imports don't become `../../../shared/...`.
- Extend the generated ESLint/Prettier config with project rules: enforce no default exports for components (easier refactors), import ordering, and a rule banning direct `fetch`/`axios` calls outside `shared/api` (keeps the API boundary honest).

### 1.4 Design system (blocked on Phase 1 Figma sign-off from the architecture doc)
- Translate design tokens (color, spacing, typography scale, radii, elevation) into `shared/theme/tokens.ts`.
- Build a small `ThemeProvider` (light/dark aware — collectors browse at conventions under all kinds of lighting, and OS-level dark mode should just work).
- Build the base primitive components first, screens later: `Text`, `Button`, `Card`, `Avatar`, `Input` (wired to `react-hook-form`), `Badge`, `EmptyState`, `Skeleton` (loading placeholders), `Sheet`/`Modal`.
- Set up a lightweight visual catalog for these primitives — either Storybook for React Native, or a simple in-app "Dev Components" screen gated behind a debug flag — so design review doesn't require navigating the full app.

### 1.5 API client layer
- `openapi-typescript` generates request/response types into `shared/api/generated/schema.ts` from an OpenAPI contract (`npm run api:codegen`). `openapi-fetch` (`shared/api/client.ts`) turns those types into a fully-typed `GET`/`POST`/... client — no hand-written request functions to keep in sync.
- `shared/api/client.ts` wraps the typed client with an `openapi-fetch` middleware: injects the bearer token on every request, and triggers sign-out on any `401`. It reads the current token from `shared/api/authToken.ts` — a neutral registry, not from `features/auth` directly (shared code must never import a feature; features import shared, never the reverse).
- Feature-level hooks (`features/collection/api.ts`, `features/auth/api.ts`, etc.) wrap the typed client in React Query queries/mutations — one file per feature, not one giant API file.
- Error envelope (`{ error: { code, message, details? } }`, per ARCHITECTURE.md §8) is parsed by `shared/api/errors.ts`'s `apiErrorMessage()` helper, used by every screen that surfaces a request failure.

#### 1.5a Mock backend server (temporary — DO NOT FORGET TO RETIRE THIS)
Implemented as a **standalone Node/Express project at `mock-server/`** (its own `package.json`, run with `npm run mock-server` from the repo root, or `cd mock-server && npm run dev`) — not MSW request-interception. It's a real local HTTP server the app talks to like it would talk to the real backend, which exercises real network/loading/error states.

Design principle: **contract-first, not ad-hoc fixtures**. `mock-server/openapi.yaml` is the single source of truth for every endpoint's request/response shape, matching ARCHITECTURE.md §8's API design. The app's TypeScript types (`shared/api/generated/schema.ts`) are generated from that file. The mock server (`mock-server/src/server.js`) implements the same contract against in-memory fixtures.

**Why this matters / how to retire it**: because the app only ever talks to a contract, not to "the mock server" as a concept, swapping in the real FastAPI backend should be a 3-step, zero-app-code-change operation once it exists:
1. Point `npm run api:codegen` at the real backend's live `/openapi.json` instead of `mock-server/openapi.yaml`, and regenerate.
2. Point `API_BASE_URL` (`shared/config/env.ts`) at the real backend.
3. Delete the entire `mock-server/` folder and its `npm run mock-server` script.

Full instructions live in `mock-server/README.md` — **read that before deleting anything**, and re-confirm step 1 actually requires no app-code changes (it won't, as long as the real backend's contract matches what's in `openapi.yaml` — any intentional deviation should be ported into the real backend's spec, not patched around in the app).

**Current coverage** (grows alongside features, per the phase plan in §2 below): auth (signup/login/refresh with single-use refresh tokens, `POST /auth/oauth/{provider}` — Google in use; `apple` still accepted by the contract), collections + items CRUD (with per-user ownership checks — 404 on other users' resources), collection stats, item photos (pre-signed upload URL → direct PUT to a `/mock-s3/*` object-storage stand-in → attach; simulated async moderation), catalog barcode scan (UPC-A normalised to GTIN-13); **Phase B social layer** — profiles (`/me`, avatars, user search, public profiles/collections, trade-history placeholder), follows, feed, posts (photo + linked item), comments, reactions, notifications, push-device registration, with optional real FCM sends via `firebase-admin` and a dev-only `POST /dev/simulate` (code in `mock-server/src/social.js`, seeds in `src/data/socialSeed.js`); **Phase C trading** — catalog search, wishlist, tradeable items, fuzzy-matched suggestions, the full trade lifecycle (offer → counteroffers → accept with item locks → proof-photo confirmations → ratings), reports and blocking, with `/dev/simulate` trade actions (code in `trading.js`, `matching.js`, `safety.js`; seeds in `src/data/tradingSeed.js`).

### 1.6 Local/offline persistence
- Start with the simpler option from the architecture doc: React Query's persisted cache (`@tanstack/query-async-storage-persister` + MMKV or AsyncStorage) for "last known good" data offline, plus an optimistic-mutation queue for writes made offline (retry on reconnect via `NetInfo`).
- Explicitly **not** doing WatermelonDB/full sync engine yet — only revisit if usage shows the simpler approach breaking down (per architecture doc §5.1).

**Implemented (offline writes):** the user's collections, items and tags are **saved on the device** (the persisted React Query cache, with no expiry — `shared/api/queryClient.ts`), and every write is **local-first**:
- `features/collection/sync.ts` defines the write ops (collection/item/tag create, rename, edit, move, delete, reorder). `commit()` applies an op to the local data immediately and appends it to the **outbox** (`shared/offline/outbox.ts`), which is persisted per user in AsyncStorage the moment it's enqueued and sent to the API strictly in order whenever online (on reconnect via NetInfo → React Query `onlineManager`, on app foreground, and with 2s→60s backoff retries).
- **Client-generated ids** (UUID v4, `shared/utils/id.ts`): creates send `id`, so ops can reference things created offline (an item in a new collection, tagged with a new value) with no id remapping. The API treats a repeated create with the same id as a no-op that returns the original (idempotent retries) — **the real backend must implement this** (see `openapi.yaml`, `CreateCollectionRequest` etc.).
- While ops are queued, fresh server data has them re-applied on top (`withPendingOps`), so refetches never undo local changes; the same reducers produce the optimistic and the replayed state.
- Failures: network/5xx/401/408/429 → keep and retry; other 4xx (e.g. a name taken on another device, or something deleted elsewhere) → dropped and listed in the sync banner ("N changes couldn't be saved" + details). Conflict policy is last-write-wins per op.
- UI: `SyncStatusBanner` (offline / syncing / retrying / rejected) on the collections list, collection screen and profile; logging out with unsynced changes asks first (they're only discarded if confirmed; an expired session keeps them for when the same user signs back in).
- **Still online-only:** photo upload/removal (queuing needs a file-system library to keep the image out of OS-cleanable temp storage) and barcode lookup (offline, the scanner goes straight to manual entry with the barcode noted). Collection stats are now computed from the locally saved items, not the `/stats` endpoint.
- Known limit: AsyncStorage holds the whole saved copy as one JSON blob; fine for thousands of items, but a very large collection would be the trigger to move to SQLite (op-sqlite/WatermelonDB).

### 1.7 Navigation shell
- Root navigator: auth stack (logged out) vs. main app (bottom tabs) — switched based on auth state from a Zustand `useAuthStore`.
- Bottom tabs: **Feed**, **Discover/Match**, **Collection**, **Trades**, **Profile** — matches the five pillars of the product.
- Deep link scheme (`hoardr://`) configured now even though nothing needs it yet — retrofitting deep links later is painful; getting the config right early is cheap. Needed later for shareable collection links, trade invites, and push-notification routing. **Correction (Phase C, C10):** only the JS side (`linking.ts`) was set up here; the scheme wasn't registered with the OS until C10 (Android intent filter, iOS `CFBundleURLTypes`), so links from outside the app didn't open it before then.

**Milestone 1 exit criteria**: app builds and runs on both platforms, shows a themed empty shell with working tab navigation, hits a mocked API through React Query, and has at least 3 reusable primitive components with tests.

---

## 2. Feature build order

Sequenced to match the backend roadmap in the architecture doc (§11) so frontend and backend land together, and ordered so each phase is demoable on its own.

### Phase A — Auth + Collection showcase (maps to architecture Phase 2)
- `features/auth`: email/password + Sign in with Google screens (Sign in with Apple deferred — see Phase A status), token storage (Keychain/Keystore via `react-native-keychain`, not AsyncStorage — tokens are sensitive), auth state hydration on app start.
- `features/collection`:
  - Collection list / grid view (ship this before the custom shelf layout — it's the functional baseline).
  - Item detail screen (photos, condition, notes, estimated value).
  - Add/edit item form (`react-hook-form` + `zod` schema shared conceptually with backend Pydantic validation rules).
  - Barcode scan flow: camera screen → on-device ML Kit scan → `POST /catalog/scan` → pre-filled item form.
  - Photo capture/upload: capture → client-side resize (`@bam.tech/react-native-image-resizer`) → pre-signed S3 URL → direct upload, with upload progress UI.
  - Collection stats widget (total items, est. value, completion % — the completion % depends on backend catalog "set" data, so stub it until BrickLink/IGDB set-completion endpoints exist).
- Defer the drag-and-drop shelf/display-case customization to Phase D — it's the highest-risk, highest-polish UI piece (flagged in the architecture doc's Phase 1 usability testing); don't let it block shipping the functional collection view.

#### Phase A status
Done (contract-first: `openapi.yaml` + `mock-server` were extended before the screens):
- **Auth**: email/password (existing) and **Google** (`@react-native-google-signin/google-signin`) via `POST /auth/oauth/{provider}`. **Sign in with Apple was removed for now** (package and code; the contract still accepts `apple`). Before any iOS App Store release it has to come back: Apple requires it whenever another social login is offered on iOS. Session in Keychain, hydrated on start. **Silent refresh**: a 401 on any non-`/auth/*` call triggers one single-flight `/auth/refresh` and replays the request; only if that fails is the user signed out (`shared/api/client.ts`, `shared/api/authToken.ts`). Sign-out also clears the persisted query cache.
- **Multiple collections** (user-defined groupings, e.g. "LEGO Star Wars", "Nintendo Switch Games"). Main flow: **create a collection → add items to it**. The Collection tab lists the user's collections (cover photo, item count, value); new users start with none and are prompted to create one. Collections can be renamed or deleted (deleting cascades to its items — the confirm dialog says how many). Items can be moved between collections from the edit form. Contract: `POST /collections`, `GET/PATCH/DELETE /collections/{id}`, `collectionId` on `UpdateItemRequest`; names are unique per user, case-insensitively (409).
- **Collection settings** (chosen when creating a collection, editable later; shown as badges on the collection list and screen):
  - **Private** (switch): only the owner sees it — for keeping track of things privately.
  - **Open for trading** (switch): when off, items can't be marked "open to trade" (the toggle is replaced by a note). **A private collection is never tradeable** (nobody else could see the items to propose a trade), so the switch is locked off while private. Turning trading off — or making a collection private — takes all of its items off trade (server and local data both).
  - **Item type**: physical / digital. Physical items require a condition; for digital items it's optional (tap the selected grade to clear it). Switching a collection to physical leaves existing condition-less items as they are, but each needs a condition when next edited; moving an item into a physical collection requires one too.
  - Defaults: public, tradeable, physical (what every collection was before). Contract: `visibility`, `isTradeable`, `itemKind` on `Collection` / `CreateCollectionRequest`, `PATCH /collections/{id}` takes `UpdateCollectionRequest`; `Item.conditionGrade` is nullable. Server rejects private+tradeable, a missing condition in a physical collection, and `isOpenToTrade` in a non-tradeable one.
- **Tags** (per collection): a collection has **tag categories** (e.g. "Pokémon", "Rarity"), each with **values** stored as `{id, label, position}` — `position` is the user's drag-and-drop order (Common → Uncommon → Rare → EX), which is what "sort by Rarity" follows (not the alphabet). An item has **at most one value per category**. Managed on the Tags screen (`TagCategoriesScreen`: add/rename/delete categories and values, drag ≡ to reorder; screen readers get move up/down actions). In the item form each category is a type-ahead picker that can create a new value inline. On a collection, **View options** groups by one category, sorts by a category's order or by date/name/value/condition (with field-specific directions like "EX first", "Newest first"), and filters by values (OR within a category, AND across); untagged items always sort last and group under "No <category>". View options persist per collection on the device (`store.ts`, AsyncStorage). Grouping/sorting/filtering is **client-side** (`itemView.ts`) — fine while a collection's items load in one request; move it server-side (query params) once item lists are paginated. Moving an item to another collection clears its tags (categories don't carry over). The drag list (`shared/components/ReorderableList`) is built on RN's PanResponder because the drag-and-drop libraries target Gesture Handler 2 and we're on v3 — **drag behaviour hasn't been tried on a device yet**.
- **Collection detail** (`features/collection`): list/grid toggle, stats card (items, est. value, completion % shown as "—" until the backend has set data), pull-to-refresh, skeleton/empty/error-with-retry states; item detail (photo strip with moderation badges, long-press to remove, edit/delete); add/edit form (RHF + zod, rules mirror the server's); barcode scanner (`react-native-vision-camera-barcode-scanner` = ML Kit, EAN/UPC only, plus manual barcode entry — useful on emulators); photo capture → resize/strip EXIF → pre-signed URL → direct PUT with progress bar → attach.
- Item screens live on the **root stack** above the tabs (tab bar hidden; the scanner `replace`s itself with the pre-filled form). Deep links: `hoardr://collections/:collectionId`, `hoardr://collections/new`, `hoardr://items/:itemId`.
- New design-system primitives: `Badge`, `Chip`, `EmptyState`, `ErrorState`, `Skeleton`, `ProgressBar`.
- Tests: API-client refresh/replay, form schema, Collection + ItemForm screens, primitives (`src/shared/testing/` has `mockApi()` + `renderWithProviders()` — tests run through the real API client against a programmed `fetch`).

Still open / needs something we don't have yet:
- **Google sign-in needs real OAuth client IDs**: set `GOOGLE_WEB_CLIENT_ID` (and `GOOGLE_IOS_CLIENT_ID` for iOS) at bundle time; without it the button shows "isn't configured for this build". Android also needs the app's SHA-1 registered in the Google Cloud project. iOS additionally needs the reversed client ID URL scheme in `Info.plist`.
- **Not yet verified on a device**: camera barcode scanning and photo capture (the Android build compiles — see §0 — but no one has pointed a real camera at a barcode yet). Demo barcodes the mock knows: printed in the mock-server startup log.
- Detox E2E for the Milestone 2 flow (§4) — Detox isn't installed yet.
- Analytics events (§3) were not added in this pass. (i18n string tables were added afterwards — see §3.)

### Phase B — Social layer MVP (maps to architecture Phase 3)
- `features/feed`: infinite-scroll feed (React Query `useInfiniteQuery`, cursor pagination per the API design), post composer (text + optional photo + optional linked item), comments, reactions.
- `features/profile`: public profile view, trade-history list (no trust score UI yet, just raw history), follow/unfollow action.
- Push notification plumbing: FCM token registration flow, foreground/background notification handling, tap-to-navigate (deep link into the relevant screen).

#### Phase B step plan
Contract-first, same as Phase A. Each step is demoable on its own.
- **B0 — Firebase for push** ✅ (Android): app ID → `com.hoardr.app`, Firebase project + `google-services.json`, Gradle plugin, `POST_NOTIFICATIONS`. See §1.1.
- **B1 — Contract + mock server** ✅ (details in `mock-server/README.md` "Social layer"; one reaction per user per post, `PUT/DELETE /posts/{id}/reaction`): cursor pagination envelope `{ data, nextCursor }` (same `data` key as the existing list endpoints); profiles (`GET /users/{id}`, `PATCH /me`, `GET /users?q=`, `GET /users/{id}/collections` — public only, private → 404); follows (`PUT/DELETE /users/{id}/follow`, followers/following lists); posts (`POST /posts` with client id, text, optional photo via the item-photo upload pattern + moderation, optional `itemId` — rejected if private or not yours; `GET/DELETE /posts/{id}`); `GET /feed?scope=following|everyone`; comments; reactions (`PUT/DELETE /posts/{id}/reactions/{type}`, small fixed set); notifications (list, mark read, unread count, each with a `hoardr://` `link`); `POST/DELETE /devices` (push tokens); `GET /users/{id}/trades` (seeded until Phase C). Mock-only: seeded users/posts, `POST /dev/simulate/...` so a seeded user can react/comment/follow, `firebase-admin` push when a service-account key path is set (otherwise log).
- **B2 — Shared building blocks** ✅: `Avatar` (photo or initials; decorative — always next to the name), `InfiniteList` (skeleton / empty / offline-not-loaded / error-with-retry / pull-to-refresh / load-more with its own retry), `shared/api/pagination.ts` (`useCursorQuery`, and `updateInPages` / `removeFromPages` / `prependToPages` / `appendToPages` for optimistic edits across every cached list under a key prefix, `trimToFirstPage` for B4's persistence), `uploadPhoto()` + `usePhotoUpload()` in `shared/api/upload.ts` (item photos now use it too), `formatRelativeTime()` ("5m" / "5 minutes ago" for screen readers; string tables, not `Intl.RelativeTimeFormat`, which Hermes doesn't reliably have). The `feed`/`notifications` i18n namespaces get created with their screens (B4/B7); profile strings go in the existing `profile` namespace.
- **B3 — Profiles** ✅ (tests only — not yet tried on a device): `features/profile` — `ProfileView` shared by the Profile tab (your profile as others see it + edit / find collectors / sync banner / log out) and `UserProfileScreen` (follow toggle, counts → follower/following lists, public collections, trade history with "show more"); `EditProfileScreen` (name, bio, avatar via front camera — `AvatarCaptureScreen`); `FollowListScreen`; `UserSearchScreen` (debounced). Follows are optimistic with rollback and online-only. Deep link `hoardr://users/:userId` (`posts/:postId` comes with B4).
  - **Other users' collections** got dedicated read-only screens (`PublicCollectionScreen`, `PublicItemScreen`, hooks in `features/collection/publicApi.ts`) instead of a `readOnly` mode on the owner screens: the owner hooks are local-first (`sync.ts` replays queued edits onto everything under `['collections']`/`['items']`) and persisted forever, so someone else's data lives under `['public', …]` / `['users', …]`, online-only and **not persisted** (`NOT_PERSISTED` + `shouldPersistQuery` in `shared/api/queryClient.ts`; your own profile is persisted).
  - The camera UI moved to `shared/camera/` (`PhotoCapture`, `CameraPermissionGate`) so item photos and avatars share it; its strings moved to `common`.
  - Avatars are camera-only for now — picking from the gallery needs a native image-picker library (worth adding for B6's post composer anyway).
- **B4 — Feed read** ✅ (tests only — not yet tried on a device): `features/feed` — Feed tab with Following/Everyone toggle (empty Following feed points to Everyone), "Find collectors" in its header; `PostCard` (author → profile, relative time, photo with pending-review badge for your own, linked item → your `ItemDetail` or someone else's `PublicItem`, reaction counts, comment count); `PostDetailScreen` (post + paginated comments, oldest first; deleted post → "This post was deleted."); a Posts section on every profile. Deep link `hoardr://posts/:postId`. All post lists live under `['feed', …]` so B5 can patch a post everywhere with `updateInPages`. **Every persisted paged list keeps only its first page** (`serializeData` in `persistOptions`); other users' lists aren't persisted at all.
- **B5 — Interactions** ✅ (tests only — not yet tried on a device): `ReactionBar` on every post (the four reactions with counts; tap to react, tap your current one to take it back — optimistic across every cached copy via `patchPost`, server counts applied on success, rolled back on error); comment box on the post screen (client id, appended when the last page is loaded, otherwise refetched; count bumped everywhere); delete your own comment, or any comment on your own post (long-press / screen-reader action); "More options → Delete post" on your own posts (removed from every list, its screen closes). Social writes are **online-only** (not in the outbox) — they explain themselves when offline.
- **B6 — Composer** ✅ (tests only — not yet tried on a device): `PostComposerScreen` (modal; "New post" in the Feed header) — text, optional photo (camera via `PostPhotoCaptureScreen`, or library), optional linked item (`LinkItemPickerScreen`: your public collections only, and only items that have synced); draft in Zustand (`draftStore.ts`, in memory) with one client id per draft so retries can't double-post; photo uploaded first, then the post is created and prepended to your feeds and profile. "Share this find" on `ItemDetailScreen` (public, synced items). Online-only.
  - **Gallery picker**: `react-native-image-picker` (pinned 8.2.1; system photo picker on Android 13+/iOS 14+, so no storage permission; iOS `NSPhotoLibraryUsageDescription` added). `shared/camera/gallery.ts` + a "Library" button in the shared `PhotoCapture` (also offered when camera access is denied) — so item photos and avatars can come from the library too. Android debug build verified after adding it (x86_64).
- **B7 — Notifications inbox** ✅ (tests only — not yet tried on a device): `features/notifications` — 🔔 with unread count in the Feed header plus a badge on the Feed tab; `NotificationsScreen` (paged; sentences built in the app from `type` + actor so they're translated; opening it marks everything read but keeps what was new highlighted while you look; "Mark all read"; tap → the notification's `link`). Links go through `app/navigation/appLinks.ts` (`pathFromAppLink` → `linkTo`), which only follows `hoardr://` links — B8's push taps use the same. Unread count polls every 60s while the app is open, and **React Query's focus is now wired to the app coming to the foreground** (`wireFocusManager`), so stale data on screen refreshes on return. Deep link `hoardr://notifications`.
- **B8 — Push (FCM)** ✅ (tests only — no push received on a device yet): `features/notifications/push.ts` — `usePushNotifications()` (mounted in `MainTabNavigator`, i.e. only while signed in): permission (Android 13+ via `PermissionsAndroid` `POST_NOTIFICATIONS` — Firebase's `requestPermission` is deprecated for that; iOS via Firebase), token → `POST /devices` (+ `onTokenRefresh`); a push while the app is open → `InAppBanner` (`banner.tsx`, rendered over everything in `RootNavigator`) + inbox/badge refetch; tap (background: `onNotificationOpenedApp`; cold start: `getInitialNotification`) → `openAppLink(data.link)`. `app/navigation/appLinks.ts` now has a `navigationRef` and `openAppLink`, which holds the link until navigation is ready and the user is signed in (`flushPendingAppLink`). Sign-out first unregisters the device (`DELETE /devices/{token}` with the still-valid session, then `deleteToken`) via the auth store's new `onBeforeSignOut` hooks (3 s cap, re-entry guarded — the call can itself 401). Background handler registered in `index.js` (no-op: the OS shows notification messages itself). Jest mock for `@react-native-firebase/messaging` in `jest.setup.js`.
  - **Trying it end to end** (needs a device/emulator with Google Play services): start the mock server with the Firebase service-account key — `FIREBASE_SERVICE_ACCOUNT=<path to key> npm run mock-server` — log in as the demo user, allow notifications, background the app, then `curl -X POST localhost:4000/dev/simulate -H "Content-Type: application/json" -d '{"action":"comment"}'` (see `mock-server/README.md`). Without the key the mock server only logs pushes.
- **B9 — Verify** ✅: see "Phase B status" below.

#### Phase B status
Done — B0–B8 above (each has its own notes), 139 Jest tests, `tsc` and `eslint` clean (0 errors), production JS bundle builds.

**Run on a device (Android emulator, API 37, Play Store image, against the mock server):** log in → notification permission prompt → device registered (`POST /devices`); Feed tab (Following/Everyone, bell + tab badge with the unread count, posts with linked items and reactions); a simulated comment (`/dev/simulate`) appears in the inbox, which highlights new items and marks them read on open; tapping it opens the post with the new comment; adding a comment (appended, count bumped); reacting 👍 (optimistic, highlighted); composer → link an item (only public collections offered; the private one is hidden) → Post (top of the feed, draft kept while picking the item); own profile; search → follow Sam (button + follower count update); an expired session (mock server restarted) signs out cleanly via the silent-refresh failure.
- **Bug found and fixed on the device**: a post's comment count in the feed could lag behind its own screen when others had commented since the feed loaded (the +1 was applied to each stale copy). Fetching a post now refreshes its copies in every list (`usePost` in `features/feed/api.ts`), with a test.

**Not yet verified:**
- **A real push arriving / being tapped.** Needs the Firebase service-account key: `FIREBASE_SERVICE_ACCOUNT=<path> npm run mock-server` (see B8 above). Without it the mock server only logs `[push] not configured …`, so the in-app banner (which reacts to a push) can't show either; the inbox and badge still update (polling every 60 s / on returning to the app).
- Camera / library photos on posts and avatars (the emulator run used text posts), and the comment box with a full on-screen keyboard (the emulator only had a floating input toolbar).
- iOS (no Mac) — including Apple push (APNs key needed, §1.1).

**Things to know when running it:**
- **Android 17 (API 37) debug builds ask for "nearby devices"** on first launch. That's `ACCESS_LOCAL_NETWORK`, added by React Native 0.88's *debug* manifest so the app can reach Metro and the mock server (`10.0.2.2`). Allow it (or `adb shell pm grant com.hoardr.app android.permission.ACCESS_LOCAL_NETWORK`); denying it leaves the app stuck on "Loading from 10.0.2.2:8081". Release builds don't request it.
- **Emulator on this Windows machine**: the default launch hung "offline" (software OpenGL failed to load); this works: `emulator -avd Medium_Phone_API_37.0 -no-snapshot-load -gpu swiftshader_indirect -cores 4` (boots in ~35 s).
- Restarting the mock server forgets every session (in-memory), so the app signs out on its next request — log in again.
- Tab bar icons come from `lucide-react-native` (drawn with `react-native-svg`, a native module, so adding it needed a native rebuild). Under Jest the icons are mocked to render nothing (`jest.setup.js`).

### Phase C — Trading core (maps to architecture Phase 4)
- `features/wishlist`: want-list management, "open to trade" toggle on owned items.
- `features/trades`:
  - Suggested direct matches screen.
  - Trade proposal composer (select items to offer/request from both parties' tagged items).
  - Proposal detail screen with accept/decline/counter actions, and a readable history of counteroffers (this is the UX that most needs to be unambiguous — a misread trade term is exactly the kind of trust failure the architecture doc calls out).
  - Trade completion flow with the required proof-photo step.
  - Rating screen after a completed trade.
- Reporting/flagging UI (report button on users/items/posts/trades) — required before this phase can go to any real external beta per App Store/Play Store UGC policy.

#### Phase C step plan
Contract-first, same as Phases A/B: C1 lands the whole trading contract + mock before any screen. Each later step is demoable on its own.

**Decisions this plan assumes** (defaults — change them before C1, since they shape the contract):
- **Matching key** (**fuzzy**, decided 2026-10-24): a want is either a catalog entry (`catalogItemId`, from barcode scan or the new catalog search) or free text. An item matches a want when the `catalogItemId`s are equal, or — unless both name *different* catalog entries — when the titles are similar: trigram similarity ≥ 0.5 (pg_trgm-style; details in `mock-server/README.md` "Trading"). Matches carry `matchKind` (catalog / title) and `similarity`, so the app can label close-but-not-exact ones. Only direct (2-party) matches; chains stay Phase D.
- **A trade = one negotiation with versions**: proposing creates a trade; a counter adds a new version to it (the server can keep `parent_offer_id` rows, the app sees one trade with a `versions[]` list). The same resource then carries acceptance, confirmations, cancellation and ratings — one list, one screen, one deep link (`hoardr://trades/:tradeId`). Only the party whose turn it is can accept/counter/decline; the proposer of the current version can withdraw it. Each version has its own id; **accept must name the version id** being accepted and is rejected (409 `offer_changed`) if a newer version exists — so nobody can accept terms they didn't see. Accept/propose/counter carry client ids (idempotent retries, per ARCHITECTURE.md §8).
- **Item availability**: only items that are open to trade, in a tradeable public collection, can be in an offer. An item can sit in several pending offers; when one is accepted, the other pending offers containing its items become `expired` ("no longer available"). Items in an accepted, unfinished trade are **locked**: they can't be deleted, moved, or taken off trade (server 409 → shows in the sync banner as a rejected change). Pending offers expire after 14 days.
- **Completion**: after accepting, each party confirms "I received the items" with a **required proof photo** (camera or library, the same upload flow as item photos). The trade completes when both have confirmed. Items you gave are then **removed from your collection** by the server (the trade history keeps a snapshot); items you received are offered as an "Add to my collection" shortcut that pre-fills the item form — no automatic copy into a collection. **Either side can cancel an accepted trade before confirming receipt**, with a reason (shows on the history; a later trust signal).
- **Ratings**: once completed, each party can rate the other once (1–5 stars + optional comment), immutable. Profiles show the average and count next to the (now real) trade history.
- **Blocking ships with reporting**: Apple's UGC rules (and the risk table in ARCHITECTURE.md §13) require block as well as report. Blocking hides each side's posts, comments and profile from the other and prevents offers in both directions.
- **Online-only writes, persisted reads**: wishlist and trade writes don't go through the outbox (same as the social writes), but your wishlist, offers and trades are persisted so they can be read offline (e.g. at a convention). The "open to trade" toggle stays an item edit, so it does go through the outbox.
- **Out of scope for Phase C**: trade chat (WebSocket — the per-version message is the only text), meetup locations, multi-party chains, analytics events, Detox (see C10).

**Steps:**
- **C1 — Contract + mock server** ✅ (details and the `/dev/simulate` trade actions in `mock-server/README.md` "Trading"; checked with an end-to-end HTTP script covering every endpoint and error path — the mock server still has no automated tests of its own):
  - Catalog: `GET /catalog/search?q=` (≥ 2 chars; the mock catalog grew to ~30 entries, `src/data/catalogSeed.js`).
  - Wishlist: `GET /wishlist`, `POST /wishlist` (client id; `catalogItemId` **or** `title`, `priority` high/normal/low, `notes`; 409 `already_wanted`), `PATCH/DELETE /wishlist/{entryId}`; `GET /users/{id}/wishlist` (wishlists are public). Each entry has `matchCount`.
  - Trade lists: `GET /me/tradeable-items`, `GET /users/{id}/tradeable-items` (`TradeItem`, locked ones with `isAvailable: false`).
  - Matches: `GET /matches/suggested` → per user (`TradePartner`: summary + rating + completed-trade count): `theyHave` / `youHave` as `MatchedItem` (`item`, `wishlistEntryId`, `wantTitle`, `matchKind`, `similarity`), `isMutual`; mutual first. Fuzzy matching lives in `mock-server/src/matching.js`.
  - Trades — **one resource for the whole lifecycle** (instead of separate offers/trades): `POST /trades` (client id), `GET /trades?box=action|waiting|closed` (cursor-paged; every trade is in exactly one box), `GET /trades/{id}`, `POST /trades/{id}/counter` (client id = version id) / `accept` (`{ versionId }`) / `decline` / `withdraw` / `proof-photos/upload-url` / `confirm-received` (`{ photoKey }`) / `cancel` (`{ reason }`) / `rating`; `GET /trades/action-count`. A `Trade` is answered from the caller's side: `youGive`/`youGet` (current terms), `versions[]` (each `by: you|partner`), `currentVersionId`, `turn`, `needsYou`, `allowedActions`, `closedBy`, `closedReason` (timed_out / items_unavailable / blocked), `confirmations`, `cancellation`, `ratings`, `expiresAt`. Trade items are **snapshots** with live `isAvailable` / `isChanged` flags. Errors (409): `offer_changed`, `item_unavailable`, `not_your_turn`, `trade_closed`, `already_confirmed`, `already_rated`, `blocked`.
  - Locks: `Item.activeTradeId` (owner-only, **optional** in the schema because the app creates items locally); item/collection writes that would pull a locked item out of its trade → 409 `item_in_trade`. Completion deletes the given items server-side.
  - Profiles: `UserProfile` gained `isBlocked`, `ratingAverage`, `ratingCount`, `completedTradeCount`; `TradeHistoryEntry` gained `rating` and is now real data (completed trades + the old seeded history, which got ratings).
  - Safety: `POST /reports` (client id; user/item/post/comment/trade; reasons spam, scam, offensive, harassment, inappropriate_photo, counterfeit, other — `other` needs `details`; an open report on the same target is reused); `PUT/DELETE /users/{id}/block` (204), `GET /me/blocks`. Blocking filters feed, comments, search, follow lists, notifications and matches; a blocker's profile/posts are 404 to the blocked user.
  - Notifications: the 11 new types, `tradeId` and `rating` on `Notification`, English push texts in the mock. **The app's inbox doesn't word the new types yet** (C8) — until then those rows render without a sentence.
  - Regenerated `schema.ts`; `tsc`, `eslint` (0 errors) and all 140 Jest tests still pass. Redocly lint reports only the `allOf` + `nullable` pattern the contract already used before Phase C (fine for `openapi-typescript`; the real backend's OpenAPI 3.1 output will use `type: [..., 'null']` instead).
- **C2 — Shared building blocks** ✅ (tests only — not yet tried on a device):
  - `features/trades/api.ts`: types, `tradeKeys` (lists under `['trades']` — the three boxes + the badge count; one trade at `['trade', id]`; all persisted, the user's own data), `patchTrade`, `onTradeChanged` (every trade write returns the whole trade: show it everywhere, then refetch the lists since it may change box), `findCachedTrade`, `useTrades(box)`, `useTrade(id)`, `useTradeActionCount()`, and the pure helpers `sideValue` / `termsProblems`. `status.ts`: `tradeStatus()` — the badge label from the user's side ("Your turn", "Confirm receipt", "You declined", …).
  - Components (`features/trades/components`): `TradeTerms` (You give → to *partner* / You get ← from *partner*, item count and estimated total per side — "At least …" when some values are unknown — plus notices for unavailable / edited items when `showProblems`), `TradeItemRow` (plain, pressable, or a checkbox for pickers), `TradeStatusBadge`. `StarRating` (read-only, one screen-reader sentence) and `StarRatingInput` (one `adjustable` control for screen readers; 44pt stars) live in `shared/components` since profiles will use them too; their strings are in `common`.
  - `trades` i18n namespace. (The `wishlist` one comes with C3, when it has something to hold.)
  - Deep links: `hoardr://trades/:tradeId` → a first, **read-only `TradeDetailScreen`** (partner with rating, status, latest message, current terms; items open as yours / theirs while the trade is open) — so trade notifications already land somewhere; C6 adds the history and actions. `hoardr://matches` / `hoardr://wishlist` (sent by the server) are aliases for `discover/matches` / `discover/wants` (`resolvePathAlias` in `linking.ts`, used by both React Navigation and `openAppLink`); the Discover tab takes a `segment` param, still a placeholder until C3/C4.
  - Persisted-cache `buster` bumped to `v4-trading` (the contract changed profile and notification shapes).
- **C3 — Wishlist** ✅ (tests only — not yet tried on a device; the scanner's want mode needs a camera):
  - `features/wishlist/api.ts`: `useWishlist` (yours, persisted — readable offline), `useUserWishlist` (others', not persisted, under `['users', id]`), `useCatalogSearch` (≥ 2 chars), `useAddWant` (client id), `useUpdateWant`, `useDeleteWant` (optimistic, rolled back on error). Every change refetches the wishlist (its `matchCount`s) and `['matches']` (C4). `normalizeTitle` / `findWant` mirror the server's "already wanted" rule. Writes are online-only.
  - **Discover tab** (`features/wishlist/screens/DiscoverScreen.tsx`): Wants / Matches segments (a `segment` link param picks one; Matches is a placeholder until C4). Wants: grouped Most wanted / Wanted / Nice to have, each want with its notes, a Catalog badge, and "N up for trade" or "Nobody has it up for trade yet"; tap to edit, long-press (or the screen-reader action) to remove after confirming; offline it still shows the saved list and explains why adding is disabled.
  - **`WantFormScreen`** (route `WantForm`): adding is two steps — *what* (debounced catalog search, "Scan a barcode", or "Add “…” as typed"), then priority (High / Normal / Low) and notes (RHF + zod, mirroring the server's limits). Editing: priority, notes, and the title for free-text wants only (catalog wants keep the catalog's name); "Remove from wishlist". Server errors such as `already_wanted` are shown on the form.
  - **Barcode scanner want mode**: `BarcodeScanner` takes `{ purpose: 'want' }` as well as `{ collectionId }`; it looks the code up and `popTo`s the form with the catalog entry, or with the unknown barcode (the form then asks to type it). Offline it says the lookup needs a connection instead of leaving.
  - **"Want this"** on `PublicItemScreen` (by catalog entry when the item has one, otherwise by title; shows "On your wishlist" when it already is). Other users' profiles have a **Wants** section ("You have N that match"); your own wishlist stays on the Discover tab.
- **C4 — Trade list + matches** ✅ (tests only — not yet tried on a device):
  - **"Open to trade" on the item** (`collection/components/TradeToggle.tsx` on `ItemDetailScreen`): a local-first item edit like any other (works offline, goes through the outbox). In a collection that isn't open for trading it's replaced by the reason; for an item locked by an accepted trade it's disabled with an explanation, an "In a trade" badge and "Open the trade". (The edit form, delete and move get the same lock treatment in C7.)
  - Once the outbox has drained, `['tradeable']` and `['matches']` are refetched too (`configureCollectionSync`'s `onDrained`), so the trade list and matches catch up with items switched on/off trade.
  - **My trade list** (`TradeListScreen`, route `TradeList`, from the Matches segment): `GET /me/tradeable-items`, locked items marked "In a trade", tap → the item; empty state points to the collections. `useUserTradeableItems(userId)` is ready for C5's picker.
  - **Matches** (`useMatches`, persisted): now the Discover tab's **default** segment. One `MatchCard` per collector — avatar, rating, "Mutual match", "Has N items you want" / "Wants N of your items", each item with the want it matched ("On your wishlist: …" for catalog/exact matches, "Similar to your want “…”" for fuzzy ones, "They want: …" for theirs). Tap the header → profile, an item → `PublicItem` / your `ItemDetail`. Empty state → "Add a want". The **"Propose trade" button arrives with the composer in C5** (`MatchCard` takes a `footer` for it).
- **C5 — Proposal composer** ✅ (tests only — not yet tried on a device):
  - **`TradeComposerScreen`** (modal route `TradeComposer`: `{ partnerId, youGive?, youGet? }` for a new offer, `{ tradeId }` for a counteroffer). Step one: "What you’d get from *partner*" (their tradeable items) and "What you’d give" (yours) as checkbox lists — items locked in another accepted trade are listed but can't be picked — plus an optional message; "Review offer" needs at least one item per side. Step two: the exact terms in `TradeTerms` (as the partner will see them, with per-side totals), the message, what happens next (accept / decline / counter, 14-day expiry), then "Send offer" / "Send counteroffer". Sent: the new trade opens (`replace` → `TradeDetail`); a counter goes back to the trade.
  - **Draft** (`trades/draftStore.ts`, Zustand, in memory): one at a time, keyed by its target — `propose:<partner>` or `counter:<trade>:<version>` — with one client id per draft (the new trade's / version's id, so retries can't double-send). Reopening the same target keeps the draft and adds the new pre-selection ("Propose a trade for this" on a second item of the same collector); a new partner, or a newer version of the trade, starts fresh.
  - A 409 `item_unavailable` drops the named items from the draft, reloads both lists and goes back to picking with an explanation. A counter on a trade that no longer allows it says so.
  - `useProposeTrade` / `useCounterTrade` (online-only, `onTradeChanged` on success), `tradeErrorCode()`.
  - **Entry points**: "Propose trade" on every match card (pre-selects what matched on both sides); "Propose trade" on other collectors' profiles (not for someone you blocked); "Propose a trade for this" on other users' items that are open to trade. The "Counter" button that opens the counter mode comes with C6.
  - **Known test-environment issue** (not new — `UserSearchScreen.test.tsx` from Phase B does it too): a few test files (`UserSearchScreen`, `WantFormScreen`, `TradeComposerScreen`) pass but keep Jest from exiting when run *on their own*; `--detectOpenHandles` reports nothing. The full suite is unaffected (Jest stops the stuck worker — the "worker process has failed to exit gracefully" warning). Worth a look before CI is set up (§4).
- **C6 — Trades tab + trade detail** ✅ (tests only — not yet tried on a device):
  - **Trades tab** (`TradesScreen`): segments **Needs you** (with the count from `/trades/action-count`) / **Waiting** / **Closed** — the API's three boxes; accepted trades sit in Needs you until you've confirmed receipt, then in Waiting. `TradeRow`: partner, "*you give* ↔ *you get*", status badge, last update. Empty Waiting points to matches. (The tab-bar badge comes with C8.)
  - **Trade screen** (`TradeDetailScreen`, now complete for negotiating): under the partner and status badge, **one sentence that says where it stands and what's next** (`tradeSituation()` — "Jonas is waiting for your answer…", "Waiting for Jonas to answer.", "Trade agreed! Once you've received…", why it expired, who cancelled and why); the latest message while open; the current `TradeTerms`; the actions; and the **history**, newest first — the first offer in full, then each counter as exactly what it changed ("Added to what you give: …", "Removed from what you get: …", via `versionChanges()`), with its message, the newest marked "Current terms" while the trade is open.
  - **Actions** are exactly the server's `allowedActions`: **Accept** (a dialog restating both sides; sends the `versionId` that was on screen), **Counter** (→ the C5 composer in counter mode), **Decline** / **Withdraw offer** (confirmed first). Online-only, with an offline explanation. A 409 `offer_changed` refetches the trade and says "The terms changed since you looked — they're updated below"; `item_unavailable` says it can't be accepted as it is but can be countered.
  - Report and block join the screen in C9; confirming receipt, cancelling and rating in C7.
- **C7 — Completion + rating** ✅ (tests only — not yet tried on a device; the proof-photo upload, like every photo upload so far, has no automated test — it needs an XHR stand-in):
  - **Accepted trade** (`HandoverSection` in `trades/components/TradeProgress.tsx`): "Handing over" — a row per side ("You received Jonas's items" / "Jonas received your items", ✓ with the date or "Not confirmed yet") with each proof photo (the partner's once moderation approves it; "waiting for review" until then). **"I received their items"** → `TradeProofCaptureScreen` (full-screen; the shared `PhotoCapture` with camera or library) → `useConfirmReceived`: the same upload pipeline as item photos (`usePhotoUpload`: resize → pre-signed URL → PUT), then `confirm-received` with the photo key. **"Cancel trade"** opens an inline form whose reason is required (the partner sees it; items on both sides become free again).
  - **Completed trade** (`CompletedSection`): "Add what you received" — pick one of your collections (chips), then "Add “…”" per received item opens the add-item form pre-filled with its title, condition and value (`ItemPrefill` gained `conditionGrade`); no collection yet → "New collection". **Ratings** both ways: "Rate Jonas" → `RateTradeScreen` (route `RateTrade`; `StarRatingInput`, optional comment, once and for good), and Jonas's rating of you when there is one.
  - **Keeping item data honest**: whenever a trade reaches accepted / completed / cancelled — your action or, seen on refetch, the partner's — your collections, items, trade list and matches are refetched (`refreshItemsIfStatusMoved` in `trades/api.ts`): items lock, unlock, or (completed) leave the giver's collection.
  - **Locked items** (`activeTradeId`): besides C4's badge and disabled "Open to trade" switch, the edit form hides the collection picker and disables its trade switch (with why), and "Delete item" is disabled with an explanation. Not covered in the UI: making a collection that holds locked items private / untradeable, or deleting it — the server refuses (409 `item_in_trade`) and the refused change shows in the sync banner like any other.
  - **Profiles**: under the bio, the star rating with its count and "N trades"; each history entry shows the partner's rating and comment (also in its screen-reader label).
- **C8 — Trade notifications** ✅ (tests only — a real push still needs the Firebase service-account key, see B8):
  - **Inbox sentences** for all 11 new types, built in the app from `type` + actor (+ `rating` for "rated your trade 4 out of 5"); the `preview` is quoted where it adds something — an offer's / counter's message, a cancellation reason, a rating comment, the matching item's title (not for reactions, where it's your own post). Types this app version doesn't know yet still show ("New activity from …") and open their link, as the contract asks. Empty-inbox text now mentions trades and matches.
  - **Links**: `pathFromAppLink` now resolves the `hoardr://matches` / `hoardr://wishlist` aliases itself, so the inbox's `linkTo` and push taps (`openAppLink`) land on the right Discover segment either way; `hoardr://trades/:id` opens the trade.
  - **Pushes** (`refreshForMessage` in `push.ts`): besides the inbox, a push about a trade refetches the trade lists, the badge count and that trade; one about a match refetches matches — whether it arrives while the app is open (banner) or is tapped.
  - **Trades tab badge**: `/trades/action-count`, polled every 60 s like the unread count (and refetched on return to the app and on a trade push); both badges share `badge()` (99+ cap) in `MainTabNavigator`.
- **C9 — Reporting + blocking** ✅ (tests only — not yet tried on a device). New feature folder `features/safety` (`safety` i18n namespace):
  - **`ReportScreen`** (modal route `Report: { targetType, targetId, subject, user? }`) instead of a bottom sheet (the design system has no sheet yet): the seven reasons as a radio group, details (required for "Something else"), "*name* isn't told who reported it", one client id per report. Afterwards: "Thanks for reporting" and, when there's a person behind it, **"Block *name*"** right there.
  - **Entry points**: users — a "⋯" header menu on other profiles (Report / Block); posts — the "⋯" menu now shows for everyone (yours: Delete; others': Report post); comments — long-press / screen-reader action "Report comment" on others' comments (on your own post, long-press offers both Delete and Report); items — "Report this item" on `PublicItemScreen`; trades — "Report a problem with this trade" on the trade screen.
  - **Blocking** (`useSetBlocked`, `useBlockActions`): a confirmation that says what it does (no posts/comments/collections either way, no follows or offers, open offers closed, they aren't told). It takes effect on screen at once — everything by that person is dropped from the cached feeds, comments, inbox, people lists and matches (new `removeWhereInPages` in `shared/api/pagination.ts`), the profile flips to "You've blocked …" with **Unblock** (no Follow / Propose) — then the server's view is refetched (it also closed open offers). **"Blocked users"** (`BlockedUsersScreen`, from the Profile tab) lists them with Unblock.
- **C10 — Verify** ✅: see "Phase C status" below.

#### Phase C status
Done — C1–C9 above (each has its own notes), 245 Jest tests, `tsc` and `eslint` clean (0 errors), production JS bundle builds. Commits C1–C10 on `phase-c-trading`.

**Milestone 4 run on a device (Android emulator, API 37, against the mock server; the seeded users played the other side via `/dev/simulate`):**
- Matches tab: mutual matches with fuzzy-title explanations ("Similar to your want “Blastoise Base Set”"), ratings on the cards.
- **The full trade lifecycle**: "Propose trade" on Sam's match → composer pre-selected what matched (a locked item listed as "In a trade", not pickable) → added an item and a message → review → sent; Sam countered (asked for the X-Wing) → the screen showed "Your turn" and the change → **countered back** without it (composer started from Sam's terms) → Sam accepted → "Handing over"; Sam confirmed → **I confirmed with a camera photo** (the real upload pipeline: resize → pre-signed URL → PUT → confirm) → completed; the history read "You countered — Removed from what you give: …" etc.
- **After completion**: the items I gave left my collection; "Add what you received" pre-filled the add-item form (title, condition, value) and saved it; **rated Sam 5 ★** with a comment; Sam rated back (4 ★) — both show on the trade, in the inbox ("Sam T. rated your trade 4 out of 5 …"), and on profiles ("Rated 4.5 out of 5 from 4 ratings · 4 trades", the history entry with Sam's rating).
- Inbox: every trade notification type worded and quoted; tapping one opened the trade. Trades tab badge counted what needs me.
- **Report & block**: reported Mira's post (server logged it) → "Block Mira K." from the thanks screen → her post left the feed at once and my open offer to her moved to Closed as Expired → unblocked from "Blocked users".
- Wishlist: added a want via catalog search ("lugia" → Lugia — Neo Genesis), High priority.

**Found and fixed on the device:**
- **A trade opened from a notification could be stale**: it still said "Sam T. hasn't rated this trade yet" after he had — the copy cached a minute earlier counted as fresh (60 s `staleTime`), and without FCM there was no push to refresh it. `useTrade` now always asks the server when the screen opens (`staleTime: 0`; the cached copy shows meanwhile). Regression test: `trades/useTrade.test.tsx`.
- **"Add what you received" invited duplicates**: the Add button stayed after adding. It now says "✓ “…” is in *collection*" when the chosen collection already has an item with that title.
- **`hoardr://` links never opened the app from outside it** (older than Phase C: the scheme was only configured in JS — `linking.ts` — never registered with the OS, so in-app notification taps worked but shared links / trade invites / `adb am start` didn't). Added the `VIEW`/`BROWSABLE` intent filter for `hoardr` to `AndroidManifest.xml` (needed a native rebuild — x86_64 debug build verified, 2 min) and `CFBundleURLTypes` to iOS `Info.plist` (the SceneDelegate already forwards URLs to `RCTLinkingManager`; iOS not built — no Mac). Verified on the emulator: a cold start from `hoardr://trades/<id>` opens the trade (session restored), and `hoardr://matches` lands on Discover › Matches.

**Not yet verified:**
- A real push (needs the Firebase service-account key — same as Phase B); the trade pushes' refresh logic is covered by tests only.
- On the device: decline / withdraw / cancel-with-reason, the 409 `offer_changed` path, locked-item edit form, the scanner's want mode (camera), offline behaviour of the trading screens, picking a proof photo from the library — all covered by Jest, not tried by hand.
- iOS (no Mac).
- Detox is still not installed (§4 wants the full trade lifecycle as the Phase C E2E flow); the manual run above went smoothly, but the lifecycle is long enough that an automated version is worth adding before the closed beta.

**Things to know when running it:**
- The **native app must be rebuilt once** for Phase C (the deep-link intent filter): `npm run android` (or `cd android && ./gradlew installDebug`).
- Driving the other side of a trade from one device: `/dev/simulate` with `trade_propose` / `trade_counter` / `trade_accept` / `trade_decline` / `trade_withdraw` / `trade_confirm` / `trade_cancel` / `trade_rate` / `match` and `"actor": "<email>"` — see `mock-server/README.md` "Trading". Screens refresh on pull-to-refresh, on opening a trade, and on returning to the app (or instantly with real pushes).
- The seed data gives the demo user an offer from Jonas waiting on them (3 versions), an offer to Mira, an accepted trade with Ana (Ana already confirmed, with a photo), a declined and a completed trade, and matches with everyone.

The original "Phase D — Polish & growth features" (architecture Phase 6, v2) was split in two (2026-10-29): what can be built and checked against the mock server goes in **Phase D**; what only makes sense once real people use the app goes in **Phase E**.

### Phase D — Growth features, built against the mock (maps to architecture Phase 6, v2)
- Badges / milestones, groups, events, and shareable public collection links.
- All of it can be driven from one device the same way Phases B and C were: seeded users plus `/dev/simulate` play the other people.

#### Phase D step plan
Contract-first, same as Phases A–C: D1 lands the whole Phase D contract + mock before any screen. Each later step is demoable on its own.

**Decisions this plan assumes:**
- **Badges are defined and awarded by the server** (`GET /badges` catalog, `GET /users/{id}/badges`, a `badge_earned` notification); the app only shows them. Milestones are server rules (first item, 10/100 items, first trade, 5 trades, first 5★ rating, first post …), so a real backend can change them without an app release.
- **Groups live on the Discover tab** as a third segment (Matches / Wants / **Groups**), not a sixth tab.
- **Public groups only** for now: anyone can find, read and join a group. Private / invite-only groups add visibility and moderation rules (and blocking interactions) that aren't worth designing before real use.
- **Group posts are ordinary posts with a `groupId`**: same `PostCard`, reactions, comments, reporting, composer. They show in the group's feed, not in the Following / Everyone feeds.
- **Events belong to a group**; any member can create one. Location is **free text + city** — no maps (would need a native maps library and an API key). RSVP is going / not going.
- **Share links**: the server issues an `https` URL per public collection (`POST /collections/{id}/share-link`, revocable). Inside the app the link resolves via `GET /share/{token}` to the public collection screen. The mock uses a placeholder host; real Android App Links / iOS Universal Links need a real domain (`assetlinks.json`, `apple-app-site-association`) and the web fallback page is a web/backend task — both noted, not built here.
- **Writes are online-only** (like social and trading writes); your own groups / badges are persisted for offline reading, other people's data isn't (`['public', …]` / `['users', …]` rules from Phase B).
- **Out of scope for Phase D**: everything in Phase E, a real push end to end (needs the Firebase service-account key), Detox (pre-beta item, §6).

**Steps:**
- **D0 — Housekeeping** ✅:
  - **CI**: `.github/workflows/ci.yml` — `npm ci`, `tsc --noEmit`, `eslint .`, `jest --ci` on every PR and push to `main` (Node 24, Ubuntu). No native builds or Detox yet.
  - **Test files that kept Jest alive** (C5 notes): queries marked `NOT_PERSISTED` carry their own 10-minute `gcTime`, which overrides the test client's `gcTime: Infinity`, so their cache-GC timers outlived the test. `jest.afterEnv.js` now gives React Query a timeout provider whose timers are `unref`'d — they fire the same, they just don't keep the process alive. `UserSearchScreen`, `WantFormScreen` and `TradeComposerScreen` now exit on their own.
- **D1 — Contract + mock server** ✅ (details, seed data and the `/dev/simulate` actions in `mock-server/README.md` "Growth (Phase D)"; checked with an end-to-end HTTP script covering every new endpoint and error path — 20 checks; the mock server still has no automated tests of its own):
  - Badges: `GET /users/{id}/badges` → `UserBadge` (`badge`, `earnedAt`, `progress` — own list only, with the unearned ones). Ten server-defined badges (`id` is a stable slug the app can translate; `name`/`description` are the English fallback), `category` collecting / social / trading / community, `target`.
  - Groups: `GET /groups?scope=mine|suggested|all&q=` (paged), `POST /groups` (client id; 409 `name_taken`), `GET/PATCH/DELETE /groups/{id}` (owner only → 403, the contract's first `Forbidden` response), `PUT/DELETE /groups/{id}/membership` (409 `owner_cannot_leave`), `GET /groups/{id}/members` (`GroupMember`: `UserListEntry` + `role` + `joinedAt`), `GET /groups/{id}/posts`. `Group` carries `owner`, `memberCount`, `upcomingEventCount`, `myRole` (owner / member / null).
  - Group posts: `CreatePostRequest.groupId` (409 `not_a_member`), `Post.group` (`GroupSummary`, **optional** in the schema so existing fixtures stay valid). Not in `GET /feed`; still on the author's profile.
  - Events: `GET /groups/{id}/events?when=upcoming|past`, `POST /groups/{id}/events` (client id, members only; creator is going; members get `event_created`), `GET /me/events` (upcoming, going), `GET/PATCH/DELETE /events/{id}` (`canEdit`: creator or group owner), `PUT/DELETE /events/{id}/rsvp` (409 `not_a_member` / `event_ended`), `GET /events/{id}/attendees`. `event_reminder` a day before (mock: checked every minute).
  - Share links: `POST/DELETE /collections/{id}/share-link` (public only — 409 `collection_private`; one per collection), `Collection.shareLink` (owner only, optional), `GET /share/{token}` → `SharedCollection` (`collection`, `owner`). Making a collection private or deleting it revokes the link.
  - Notifications: `badge_earned` (actor = you), `event_created`, `event_reminder`; optional `badgeId` / `groupId` / `eventId` on `Notification`. Reports: `group` and `event` targets. Blocking hides the other person's group posts, memberships, events and RSVPs.
  - Regenerated `schema.ts`; `tsc`, `eslint` and all 245 Jest tests still pass.
- **D2 — Data layer** ✅ (tests only):
  - `features/badges/api.ts`: `useUserBadges(userId)` under `['users', id, 'badges']` (yours persisted, others' `NOT_PERSISTED` — so blocking and profile refreshes cover them), `useMyBadge(badgeId)`.
  - `features/groups/api.ts` (groups **and** events — one feature folder): `groupKeys` (lists under `['groups', 'list', scope, q]`, one group at `['groups', id]`, members) and `eventKeys` (`['events', 'group', groupId, when]`, `['events', 'mine']`, one event, attendees). **Group posts are cached under `['feed', 'group', id]`**, so the feed's `patchPost` (reactions, comment counts, deleting) reaches them unchanged. Persisted: your groups (`scope=mine`, no search) and the events you're going to; the rest is session-only. Reads: `useGroups(scope, q)`, `useGroup` (placeholder from any cached list), `useGroupMembers`, `useGroupPosts`, `useGroupEvents(groupId, when)`, `useMyEvents`, `useEvent`, `useEventAttendees`. Writes (online-only, `networkMode: 'always'`): `useCreateGroup` / `useCreateEvent` (draft client ids), `useUpdateGroup`, `useDeleteGroup`, `useUpdateEvent`, `useDeleteEvent`, and **optimistic** `useSetMembership` / `useSetRsvp` (applied to every cached copy, rolled back on error). Writes that can earn a badge refetch your badges. `hasEnded(event)`.
  - `useCreatePost` takes an optional `groupId`: a group post goes to the top of that group's list instead of the feeds (and `groupId` is only sent when set).
  - Blocking also drops the person from cached group members, event attendees and events they created, then refetches groups and events.
  - `apiErrorCode(error)` in `shared/api/errors.ts` (the generic form of `tradeErrorCode`). Persisted-cache `buster` → `v5-growth`.
  - The i18n namespaces (`badges`, `groups`, `events`) and deep links come with their screens (D3–D6).
- **D3 — Badges** ✅ (tests only — not yet tried on a device). `features/badges` (`badges` i18n namespace):
  - **On every profile** (`ProfileBadges` in `ProfileView`, under the header): the earned badges as a horizontal row of medallions (`BadgeIcon`: the category's icon on the brand colour once earned, muted with a lock until then — decorative, the name is always next to it). Your own adds "N of 10 earned" and **All badges**; others' lists only hold what they've earned. Pull-to-refresh refreshes badges too.
  - **`BadgesScreen`** (route `Badges: { userId }`): Earned / Still to earn grids; unearned ones show "9 of 10".
  - **`BadgeDetailScreen`** (route `BadgeDetail: { badgeId, userId? }` — `userId` defaults to you): name, category, how to earn it, "Earned 3 Oct 2026" or "Not earned yet" with a progress bar. Deep link `hoardr://badges/:badgeId` (what `badge_earned` links to).
  - **Names and descriptions are translated per badge id** (`badges:names.*`); a badge this app version doesn't know falls back to the server's English (`useBadgeText`).
  - **Inbox**: "You earned a badge: See you there" (translated name; tap → the badge). A push with a `/badges/…` link refetches your badges; one with an `/events/…` link refetches events (for D5).
- **D4 — Groups** ✅ (tests only — not yet tried on a device). `features/groups` (`groups` i18n namespace):
  - **Discover › Groups** (third segment, `hoardr://discover/groups`; `GroupsSegment`): "New group", a debounced name search (2+ letters, all groups), otherwise **Your groups** (persisted — shown offline) and **Groups to join** (biggest first, "Show more"). `GroupRow`: initials avatar, members, upcoming events, a Yours / Member badge.
  - **`GroupDetailScreen`** (route `GroupDetail`, deep link `hoardr://groups/:groupId`): initials avatar, name, description, "Started by …" (→ profile), "N members" (→ `GroupMembersScreen`, owner marked), **Join group / Leave group** (optimistic; leaving confirms that your RSVPs go too; the owner can't leave), the group's posts with "Post in this group" for members ("Join the group to post in it." otherwise). "⋯": the owner gets Edit / Delete (confirmed: posts and events go too); others Report group (with a block offer for the owner afterwards, like every report). A deleted group says so.
  - **`GroupFormScreen`** (modal route `GroupForm`, create or `{ groupId }` to edit): name + optional description (RHF + zod mirroring the server), one client id per draft; `name_taken` shows on the name field. Created → `replace` with the new group.
  - **Group posts**: the composer takes `groupId` ("Posting in LEGO Star Wars Fans"); `PostCard` shows "in *group*" (→ the group) under the author — except inside that group (`showGroup={false}`).
- **D5 — Events** ✅ (tests only — not yet tried on a device). In `features/groups` (`events` i18n namespace):
  - **On the group screen** (`GroupEvents`, above the posts): what's coming up (`EventRow`: a calendar-leaf date, title, "Sat, 1 Nov 2026, 18:00 – 21:00", city, "N going", a "You're going" badge), "Plan an event" for members, past events on request.
  - **Discover › Groups** starts with **Your upcoming events** (`/me/events`, persisted — shows offline) when there are any.
  - **`EventDetailScreen`** (route `EventDetail`, deep link `hoardr://events/:eventId`): title, "In *group*" (→ the group), when, where (location + city), details, "N going" (→ `EventAttendeesScreen`), "Planned by …". **I'm going / Not going after all** (optimistic); someone not in the group is pointed to it ("Join LEGO Star Wars Fans to say you're going."); an ended event says "This event is over." "⋯": the creator or group owner gets Edit / Delete (confirmed); others Report event.
  - **`EventFormScreen`** (modal route `EventForm`: `{ groupId }` to plan, `{ eventId }` to edit): title, **date and start time as steppers** (« ‹ Sat, 1 Nov 2026 › » by day / week, − 18:00 + by 30 minutes; one `adjustable` control each for screen readers), duration chips (not set / 1–4 hours), where, city, details. Starts tomorrow at 18:00 for 3 hours. **No native date picker**: `@react-native-community/datetimepicker` would mean a native rebuild for a mock-only phase — worth swapping in once real users try it. Times in the past are refused before sending; editing doesn't resend an unchanged start (it may already have passed). One client id per draft.
  - Dates and times use the device locale (`formatDateTime`, `formatDay`, `formatTime`, `formatTimeRange` in `shared/utils/format.ts`).
  - **Inbox**: "Mira K. planned an event in one of your groups" / "Coming up within a day — you're going", both quoting the event's title and opening it.
- **D6 — Share links** ✅ (tests only — not yet tried on a device):
  - **`ShareCollectionCard`** on your own public collections (under the stats): "Share collection" makes the link (`features/collection/shareApi.ts`, online-only) and opens the system share sheet (RN `Share`, no native module) with "*name* — my collection on Hoardr: *url*"; once there's a link, "Share link" again or **Stop sharing** (confirmed). The link rides on the cached collection (`Collection.shareLink`). Private collections show nothing (the server revokes the link when one is made private). A collection created offline and not yet synced says so instead of failing vaguely.
  - **`SharedCollectionScreen`** (route `SharedCollection: { token }`, deep links `hoardr://share/:token` and the https share URL): looks the link up, then `replace`s itself with the read-only `PublicCollection` — or your own `CollectionDetail` if it's yours. A revoked / private / deleted link: "This link doesn't work any more".
  - **https links**: `env.shareLinkBaseUrl` (`SHARE_LINK_BASE_URL`, default `https://hoardr.app/c`, matching the mock's `SHARE_BASE_URL`) — its origin is a linking prefix and `c/<token>` resolves to `share/<token>` (`resolvePathAlias`), so pasted / in-app https links open the right screen. **Not done, on purpose**: the native side of App Links / Universal Links (Android `autoVerify` intent filter for the host, iOS associated-domains entitlement) — that needs the real domain to exist and serve `assetlinks.json` / `apple-app-site-association`, and a web fallback page for people without the app; both are backend/web tasks. Until then a tapped https link opens the browser, and `hoardr://share/<token>` is the way to try it (`adb shell am start -a android.intent.action.VIEW -d hoardr://share/demo-mira-ucs`).
- **D7 — Verify** ✅: see "Phase D status" below.

#### Phase D status
Done — D0–D6 above (each has its own notes), 279 Jest tests, `tsc` and `eslint` clean (0 errors). Commits D0–D7 on `phase-d-growth`. No native changes in Phase D (no rebuild needed after Phase C's).

**Milestone 5 run on a device (Android emulator, API 37, against the mock server):**
- Discover › Groups: Your groups (LEGO Star Wars Fans, "Member"), Groups to join, search box, New group.
- The LEGO group: description, "Started by Mira K.", 3 members, Leave group; Events (build night tomorrow, swap meet, "Show past events"); posts. **Said I'm going** to the build night (3 going, "You're going.", Not going after all) → that earned **See you there**.
- **Posted in the group** from "Post in this group" ("Posting in LEGO Star Wars Fans") → top of the group's posts; on my profile it reads "in LEGO Star Wars Fans"; not in the Following / Everyone feeds.
- **Inbox**: "Jonas P. planned an event in one of your groups “Minifig swap”" (`/dev/simulate event_create`), "Coming up within a day — you're going “UCS build night”" (the mock's reminder check, right after the RSVP), "You earned a badge: See you there" → the badge screen ("Earned Oct 29, 2026").
- **Profile → All badges**: 6 earned, 4 still to earn with progress (Shelf starter 9 of 10, Hoarder 9 of 100, Crowd pleaser 2 of 10, Seasoned trader 3 of 5).
- **Share links**: `adb … -d hoardr://share/demo-mira-ucs` from outside the app → Mira's UCS LEGO, read-only. On my own LEGO collection: Share collection → the system share sheet with "LEGO Star Wars — my collection on Hoardr: https://hoardr.app/c/…"; afterwards the card offers Share link / Stop sharing.
- **Planned an event** (Plan an event → title, date stepper » one week, time + 1 hour, 3 hours, where, city) → opened as "Sat, Nov 7, 2026, 7:00 PM – 10:00 PM", Cafe Central, Vienna, 1 going, "Planned by Demo Collector".

**Found and fixed on the device:** the seeded Phase D notifications (backdated badges and "planned an event") arrived unread, so the inbox badge started at 19. The mock now marks them read at startup.

**Not yet verified:**
- On the device: creating / editing / deleting a group, leaving one, the members and attendees lists, editing / deleting an event, past events, reporting a group or event, Stop sharing, a revoked link, offline behaviour of the new screens, the screen-reader paths (adjustable steppers) — all covered by Jest, not tried by hand.
- Real pushes for badges and events (same Firebase service-account key as Phases B/C); tapping an https share link outside the app (needs the real domain — see D6).
- iOS (no Mac).

**Things to know when running it:**
- Seeded: the demo user is in **LEGO Star Wars Fans** (Mira's; build night tomorrow, swap meet in 12 days) and not in Retro Game Hunters / Pokémon TCG Traders; *Shelf starter* is one item away; `hoardr://share/demo-mira-ucs` is a working share link. `/dev/simulate` actions: `group_post`, `event_create`, `event_reminder`, `group_join` (`mock-server/README.md` "Growth (Phase D)").
- Small polish noticed, not changed: the All badges grid is left-aligned (three per row with space on the right on a medium phone).

### Phase E — Features that need real users (maps to architecture Phase 6, v2)
**To be implemented once there are real users testing the app** (the closed beta or later) — not before. Both features depend on things a mock and one test device can't give us:
- **Shelf / display-case drag-and-drop customization** (Reanimated + Gesture Handler). The plan always said to build it after the functional collection view has been validated with real users, and the architecture doc flags it as the highest-risk UI (performance on low-end Android, and whether people want it at all). Outline for when it starts: a throwaway drag spike on Gesture Handler v3 (`ReorderableList` uses PanResponder because the drag libraries target GH2) profiled on a low-end device; then a read-only shelf view; then the editor (screen-reader alternative: "move to shelf N, position M"); then layout persistence through the outbox, with the grid/list view kept as the fallback.
- **Multi-party trade chain visualization** — needs real design input and the backend's finalized chain-detection output; the architecture doc wants it validated with real users before building, and it only matters once there are enough active traders for chains to exist. Until then the inbox already shows unknown notification types ("New activity from …").

---

## 3. Cross-cutting concerns (ongoing, not a phase)

- **Accessibility**: dynamic type support, screen-reader labels on every interactive element, minimum touch target sizes — check this per-screen as it's built, not as a pass at the end.
- **Error & empty states**: every list/detail screen needs a loading skeleton, an empty state, and an error-with-retry state from day one — these are part of the component contract, not an afterthought.
- **Analytics instrumentation**: wire up the success metrics defined in the architecture doc's Phase 0 (activation, engagement, trading-health events) as features ship, not retroactively — pick an events library (e.g., Segment, or a thin custom wrapper around whatever backend analytics sink is chosen) and instrument the key actions (item added, trade proposed, trade completed) as part of each feature's definition of done.
- **i18n readiness** — **in place**: every user-facing string goes through a string table, so a later localization pass doesn't touch screens.
  - Library: `i18next` + `react-i18next` (pure JS, plurals via `Intl.PluralRules`). Device locale comes from Hermes' `Intl` (no `react-native-localize` native module); it's read at startup.
  - Tables live next to the code that uses them, one namespace each: `shared/i18n/common.en.ts` (shared components, errors, sync banner), `app/i18n/app.en.ts` (tabs, placeholders), `features/auth/strings.en.ts`, `features/profile/strings.en.ts`, `features/collection/strings/{collections,items,tags}.en.ts`. All are registered in `app/i18n/resources.ts`.
  - Keys are **type-checked** (`app/i18n/i18next.d.ts`): `t('collections:detail.scanBarcode')` with a wrong key or missing `{{value}}` is a compile error.
  - Usage: in components `const { t } = useTranslation('items')`; outside React (validation, error text, outbox op descriptions) `i18n.t('items:…')` from `@shared/i18n`, always evaluated lazily (zod messages as `{ error: () => i18n.t(…) }`) so nothing is frozen at import time. Plurals use `_one`/`_other` keys with `count`; never build sentences by concatenation.
  - Numbers/dates format with the full device locale (`shared/utils/format.ts`), even while text falls back to English.
  - **Adding a language**: create `*.de.ts` files with the same shape, add `de: {...}` to `resources.ts`, add `'de'` to `SUPPORTED_LANGUAGES` in `shared/i18n/index.ts`.
  - Not done: a lint rule that flags hard-coded JSX strings (e.g. `eslint-plugin-i18next`'s `no-literal-string`) — worth adding so new screens can't regress.

---

## 4. Testing strategy (frontend-specific)

| Layer | Tooling | When |
|---|---|---|
| Component/unit | Jest + React Native Testing Library | Written alongside each component/screen, not after |
| Hooks/state | Jest, mocking the API client | Alongside each feature's data hooks |
| Visual regression (optional) | Storybook + snapshot, if Storybook is adopted in §1.4 | Per primitive component |
| E2E | Detox | One flow per phase milestone: Phase A → signup+add item+scan; Phase C → full trade lifecycle |
| Manual device matrix | Physical/emulated low-end Android + a recent iPhone | Before each TestFlight/Play internal release |

CI (GitHub Actions, per architecture doc §9.3): on every PR run `tsc --noEmit`, `eslint .`, `jest`; on merge to `main`, additionally trigger an EAS/Fastlane build to the internal testing tracks. Add this workflow file as part of Milestone 1, not later — catching a broken build on day one is cheap, catching it after 10 features are built is not.

---

## 5. Definition of done, per milestone

- **Milestone 1 (Foundations)**: see §1 exit criteria above.
- **Milestone 2 (Phase A)**: a user can sign up, scan a barcode, see it resolved against the catalog, save it with a photo and condition grade, and see it in their collection list — against the mocked API, then re-verified against the real backend once Phase 2 backend work lands.
- **Milestone 3 (Phase B)**: a user can post about a find, see others' posts in a feed, comment/react, and receive a push notification when someone interacts with their content.
- **Milestone 4 (Phase C)**: two test accounts can complete a full trade — propose, counter, accept, mark complete with proof photo, rate each other — with reporting available throughout. This is the closed-beta gate from the architecture doc.
- **Milestone 5 (Phase D)**: badges, groups/events and shareable collection links work against the mocked API — a user can earn a badge, join a group, post in it, RSVP to an event, and share a collection link that opens in the app.
- **Milestone 6 (Phase E)**: shelf customization and multi-party trade chains are live, validated with real users; app is feature-complete for public launch pending the architecture doc's Phase 5 hardening (load/security testing, store listing, phased rollout).

---

## 6. Immediate next actions

Foundations (§1) are done — items 1–5 below (the original plan) are complete. Remaining before starting Phase B:

1. ~~Wire native module config (§1.1) and confirm a clean `run-android` build.~~ Done; Android debug build verified (see §0 for the extra peer deps that were needed).
2. ~~Create the `src/` folder structure (§1.2) and move `App.tsx` into it.~~ Done.
3. ~~Stand up `ThemeProvider` + 3–4 base primitives (§1.4) so there's something to build screens with.~~ Done (`Text`, `Button`, `Card`, `TextField`).
4. ~~Stand up the API client wrapper + a mock backend (§1.5/§1.5a) so feature work doesn't block on backend availability.~~ Done — standalone `mock-server/`, not MSW (see §1.5a for why and the retirement checklist — **do not forget to retire it once the real backend exists**).
5. ~~Build the navigation shell (§1.7) and ship Milestone 1.~~ Done.
5a. ~~Verify the app actually runs end-to-end on a device/emulator.~~ Done — confirmed working on Android (login → Collection tab shows seeded mock-server data). See the Metro babel-plugin fix noted in §0 if this regresses after touching `babel.config.js`.
6. ~~Finish the rest of Phase A.~~ Done — see "Phase A status" in §2. **Next**: run the Milestone 2 flow on a physical Android device (real camera scan + photo upload), and get Google OAuth client IDs so social sign-in can be exercised.
7. ~~Create a real Firebase project and drop in `google-services.json` (see §1.1) before wiring push notifications in Phase B.~~ Done for Android (Phase B step B0); iOS still needs an Apple Developer account.
8. Add the GitHub Actions CI workflow from §4 (`tsc`, `eslint`, `jest` on every PR) — not yet created.
9. ~~Phase B~~ Done — see "Phase B status" in §2. **Next**: see a real push end to end (Firebase service-account key on the mock server), then start Phase C (trading core) — contract-first again: trades/wishlist endpoints in `openapi.yaml` + `mock-server` before any screens.
10. ~~Phase C~~ Done — see "Phase C status" in §2. **Next**: before the closed beta (Milestone 4 is its gate), a real push end to end, Detox for the trade lifecycle, the CI workflow (item 8), and the test files that keep Jest alive on their own (C5 notes); then Phase D.
11. ~~Phase D~~ Done — see "Phase D status" in §2. **Next**: the closed beta (Milestone 4's gate still wants a real push end to end and Detox for the trade lifecycle); Phase E starts once real users are testing the app.
