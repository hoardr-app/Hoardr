// A neutral registry so `shared/api` can attach auth headers and react to 401s
// without importing from `features/auth` (shared must never depend on a
// feature — see docs/FRONTEND_PLAN.md §1.2). `features/auth`'s store is the
// only thing that calls `setAccessToken` / `setUnauthorizedHandler`.

let currentAccessToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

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
