// A neutral registry so `shared/api` can attach auth headers, refresh expired
// sessions, and react to 401s without importing from `features/auth` (shared
// must never depend on a feature — see docs/FRONTEND_PLAN.md §1.2).
// `features/auth`'s store is the only thing that registers these.

let currentAccessToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;
let sessionRefresher: (() => Promise<string | null>) | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  currentAccessToken = token;
}

export async function getAccessToken(): Promise<string | null> {
  return currentAccessToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export async function handleUnauthorized() {
  unauthorizedHandler?.();
}

/** Registers the function that trades the refresh token for a new access token (null = refresh failed). */
export function setSessionRefresher(refresher: (() => Promise<string | null>) | null) {
  sessionRefresher = refresher;
}

/**
 * Refreshes the session, collapsing concurrent callers into one request —
 * several queries usually 401 at once when an access token expires, and
 * refresh tokens are single-use, so firing one refresh per query would
 * invalidate all but the first.
 */
export function refreshSession(): Promise<string | null> {
  if (!sessionRefresher) return Promise.resolve(null);
  if (!inFlightRefresh) {
    inFlightRefresh = sessionRefresher()
      .catch(() => null)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}
