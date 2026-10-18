# Hoardr — Frontend (React Native) Implementation Plan

Scope: the mobile app only (`C:\Users\ritti\AndroidStudioProjects\HoardrApp`). This plan picks up where the top-level architecture doc leaves off (see its §5 "Mobile App Architecture") and turns it into an ordered, buildable sequence of work — from the current empty scaffold to a beta-ready app.

## 0. Current state (baseline)

**§1 Foundations is implemented** (as of the commit following `abaf1f4`):
- React Native 0.88 + TypeScript scaffold, Node 24 toolchain.
- Native module wiring (§1.1): Reanimated Babel plugin, `GestureHandlerRootView`, Android `CAMERA` permission + features, iOS `NSCameraUsageDescription`. Firebase native config files (`google-services.json` / `GoogleService-Info.plist`) are **not** set up — they need a real Firebase project and are gitignored; see §1.1 below before using push notifications.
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

Not done yet: Phases B–D, the shelf/display-case customization UI, and Storybook/visual catalog for the design system.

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
- **Firebase**: create a Firebase project, download `google-services.json` → `android/app/`, and `GoogleService-Info.plist` → `ios/HoardrApp/` (gitignored — do **not** commit these; add to `.gitignore` now and document in README how a new dev obtains them).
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

**Current coverage** (grows alongside features, per the phase plan in §2 below): auth (signup/login/refresh with single-use refresh tokens, `POST /auth/oauth/{provider}` for Google/Apple), collections + items CRUD (with per-user ownership checks — 404 on other users' resources), collection stats, item photos (pre-signed upload URL → direct PUT to a `/mock-s3/*` object-storage stand-in → attach; simulated async moderation), catalog barcode scan (UPC-A normalised to GTIN-13). Trades/wishlist/social endpoints get added to `openapi.yaml` + `server.js` when Phase B/C work starts — do this *before* building those screens, same contract-first order as Phase A.

### 1.6 Local/offline persistence
- Start with the simpler option from the architecture doc: React Query's persisted cache (`@tanstack/query-async-storage-persister` + MMKV or AsyncStorage) for "last known good" data offline, plus an optimistic-mutation queue for writes made offline (retry on reconnect via `NetInfo`).
- Explicitly **not** doing WatermelonDB/full sync engine yet — only revisit if usage shows the simpler approach breaking down (per architecture doc §5.1).

### 1.7 Navigation shell
- Root navigator: auth stack (logged out) vs. main app (bottom tabs) — switched based on auth state from a Zustand `useAuthStore`.
- Bottom tabs: **Feed**, **Discover/Match**, **Collection**, **Trades**, **Profile** — matches the five pillars of the product.
- Deep link scheme (`hoardr://`) configured now even though nothing needs it yet — retrofitting deep links later is painful; getting the config right early is cheap. Needed later for shareable collection links, trade invites, and push-notification routing.

**Milestone 1 exit criteria**: app builds and runs on both platforms, shows a themed empty shell with working tab navigation, hits a mocked API through React Query, and has at least 3 reusable primitive components with tests.

---

## 2. Feature build order

Sequenced to match the backend roadmap in the architecture doc (§11) so frontend and backend land together, and ordered so each phase is demoable on its own.

### Phase A — Auth + Collection showcase (maps to architecture Phase 2)
- `features/auth`: email/password + Sign in with Apple + Sign in with Google screens, token storage (Keychain/Keystore via `react-native-keychain`, not AsyncStorage — tokens are sensitive), auth state hydration on app start.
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
- **Auth**: email/password (existing), **Google** (`@react-native-google-signin/google-signin`) and **Apple** (`@invertase/react-native-apple-authentication`, iOS only — shown only where `appleAuth.isSupported`) via `POST /auth/oauth/{provider}`. Session in Keychain, hydrated on start. **Silent refresh**: a 401 on any non-`/auth/*` call triggers one single-flight `/auth/refresh` and replays the request; only if that fails is the user signed out (`shared/api/client.ts`, `shared/api/authToken.ts`). Sign-out also clears the persisted query cache.
- **Multiple collections** (user-defined groupings, e.g. "LEGO Star Wars", "Nintendo Switch Games"). Main flow: **create a collection → add items to it**. The Collection tab lists the user's collections (cover photo, item count, value); new users start with none and are prompted to create one. Collections can be renamed or deleted (deleting cascades to its items — the confirm dialog says how many). Items can be moved between collections from the edit form. Contract: `POST /collections`, `GET/PATCH/DELETE /collections/{id}`, `collectionId` on `UpdateItemRequest`; names are unique per user, case-insensitively (409).
- **Tags** (per collection): a collection has **tag categories** (e.g. "Pokémon", "Rarity"), each with **values** stored as `{id, label, position}` — `position` is the user's drag-and-drop order (Common → Uncommon → Rare → EX), which is what "sort by Rarity" follows (not the alphabet). An item has **at most one value per category**. Managed on the Tags screen (`TagCategoriesScreen`: add/rename/delete categories and values, drag ≡ to reorder; screen readers get move up/down actions). In the item form each category is a type-ahead picker that can create a new value inline. On a collection, **View options** groups by one category, sorts by a category's order or by date/name/value/condition (with field-specific directions like "EX first", "Newest first"), and filters by values (OR within a category, AND across); untagged items always sort last and group under "No <category>". View options persist per collection on the device (`store.ts`, AsyncStorage). Grouping/sorting/filtering is **client-side** (`itemView.ts`) — fine while a collection's items load in one request; move it server-side (query params) once item lists are paginated. Moving an item to another collection clears its tags (categories don't carry over). The drag list (`shared/components/ReorderableList`) is built on RN's PanResponder because the drag-and-drop libraries target Gesture Handler 2 and we're on v3 — **drag behaviour hasn't been tried on a device yet**.
- **Collection detail** (`features/collection`): list/grid toggle, stats card (items, est. value, completion % shown as "—" until the backend has set data), pull-to-refresh, skeleton/empty/error-with-retry states; item detail (photo strip with moderation badges, long-press to remove, edit/delete); add/edit form (RHF + zod, rules mirror the server's); barcode scanner (`react-native-vision-camera-barcode-scanner` = ML Kit, EAN/UPC only, plus manual barcode entry — useful on emulators); photo capture → resize/strip EXIF → pre-signed URL → direct PUT with progress bar → attach.
- Item screens live on the **root stack** above the tabs (tab bar hidden; the scanner `replace`s itself with the pre-filled form). Deep links: `hoardr://collections/:collectionId`, `hoardr://collections/new`, `hoardr://items/:itemId`.
- New design-system primitives: `Badge`, `Chip`, `EmptyState`, `ErrorState`, `Skeleton`, `ProgressBar`.
- Tests: API-client refresh/replay, form schema, Collection + ItemForm screens, primitives (`src/shared/testing/` has `mockApi()` + `renderWithProviders()` — tests run through the real API client against a programmed `fetch`).

Still open / needs something we don't have yet:
- **Google sign-in needs real OAuth client IDs**: set `GOOGLE_WEB_CLIENT_ID` (and `GOOGLE_IOS_CLIENT_ID` for iOS) at bundle time; without it the button shows "isn't configured for this build". Android also needs the app's SHA-1 registered in the Google Cloud project. iOS additionally needs the reversed client ID URL scheme in `Info.plist`.
- **Apple sign-in** needs the "Sign in with Apple" capability on the iOS target — untestable until there's a Mac.
- **Not yet verified on a device**: camera barcode scanning and photo capture (the Android build compiles — see §0 — but no one has pointed a real camera at a barcode yet). Demo barcodes the mock knows: printed in the mock-server startup log.
- Detox E2E for the Milestone 2 flow (§4) — Detox isn't installed yet.
- Analytics events and i18n string tables (§3) were not added in this pass.

### Phase B — Social layer MVP (maps to architecture Phase 3)
- `features/feed`: infinite-scroll feed (React Query `useInfiniteQuery`, cursor pagination per the API design), post composer (text + optional photo + optional linked item), comments, reactions.
- `features/profile`: public profile view, trade-history list (no trust score UI yet, just raw history), follow/unfollow action.
- Push notification plumbing: FCM token registration flow, foreground/background notification handling, tap-to-navigate (deep link into the relevant screen).

### Phase C — Trading core (maps to architecture Phase 4)
- `features/wishlist`: want-list management, "open to trade" toggle on owned items.
- `features/trades`:
  - Suggested direct matches screen.
  - Trade proposal composer (select items to offer/request from both parties' tagged items).
  - Proposal detail screen with accept/decline/counter actions, and a readable history of counteroffers (this is the UX that most needs to be unambiguous — a misread trade term is exactly the kind of trust failure the architecture doc calls out).
  - Trade completion flow with the required proof-photo step.
  - Rating screen after a completed trade.
- Reporting/flagging UI (report button on users/items/posts/trades) — required before this phase can go to any real external beta per App Store/Play Store UGC policy.

### Phase D — Polish & growth features (maps to architecture Phase 6, v2)
- Shelf/display-case drag-and-drop customization (Reanimated + Gesture Handler) — build this once the functional collection view has been validated with real users.
- Groups, events, badges/milestones screens.
- Shareable public collection page (deep-link + possibly a web fallback view, out of scope for the RN app itself).
- Multi-party trade chain visualization — needs real design input once the backend's chain-detection output shape is finalized; don't build the UI speculatively.

---

## 3. Cross-cutting concerns (ongoing, not a phase)

- **Accessibility**: dynamic type support, screen-reader labels on every interactive element, minimum touch target sizes — check this per-screen as it's built, not as a pass at the end.
- **Error & empty states**: every list/detail screen needs a loading skeleton, an empty state, and an error-with-retry state from day one — these are part of the component contract, not an afterthought.
- **Analytics instrumentation**: wire up the success metrics defined in the architecture doc's Phase 0 (activation, engagement, trading-health events) as features ship, not retroactively — pick an events library (e.g., Segment, or a thin custom wrapper around whatever backend analytics sink is chosen) and instrument the key actions (item added, trade proposed, trade completed) as part of each feature's definition of done.
- **i18n readiness**: even if v1 ships English-only, route all user-facing strings through a string table (`react-native-localize` + a simple key-based lookup) so a later localization pass doesn't require touching every screen.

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
- **Milestone 5 (Phase D)**: shelf customization, groups/events, and badges are live; app is feature-complete for public launch pending the architecture doc's Phase 5 hardening (load/security testing, store listing, phased rollout).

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
7. Create a real Firebase project and drop in `google-services.json`/`GoogleService-Info.plist` (gitignored, see §1.1) before wiring push notifications in Phase B.
8. Add the GitHub Actions CI workflow from §4 (`tsc`, `eslint`, `jest` on every PR) — not yet created.
