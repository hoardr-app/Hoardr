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

Demo account seeded on boot: `demo@hoardr.app` / `password123`.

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
