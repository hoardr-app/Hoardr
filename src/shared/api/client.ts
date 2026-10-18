import createClient, { Middleware } from 'openapi-fetch';
import type { paths } from './generated/schema';
import { env } from '@shared/config/env';
import { getAccessToken, handleUnauthorized, refreshSession } from './authToken';

// Typed against mock-server/openapi.yaml today; repointing this at the real
// backend is a matter of regenerating `generated/schema.ts` from its
// /openapi.json (see `npm run api:codegen` and mock-server/README.md) and
// changing env.apiBaseUrl. No call sites should need to change if the
// contract matches.

// A request body can only be read once, so keep an untouched copy of each
// in-flight request in case it has to be replayed after a token refresh.
const replayableRequests = new Map<string, Request>();

// /auth/* endpoints answer 401 for "wrong password" or "bad refresh token" —
// those are results to show the user, not an expired session.
function isAuthEndpoint(schemaPath: string) {
  return schemaPath.startsWith('/auth/');
}

const authMiddleware: Middleware = {
  async onRequest({ request, schemaPath, id }) {
    const token = await getAccessToken();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    if (!isAuthEndpoint(schemaPath)) {
      replayableRequests.set(id, request.clone());
    }
    return request;
  },
  async onResponse({ response, schemaPath, id, options }) {
    const original = replayableRequests.get(id);
    replayableRequests.delete(id);
    if (response.status !== 401 || isAuthEndpoint(schemaPath) || !original) {
      return response;
    }

    // Access tokens are short-lived: try one silent refresh + replay before
    // giving up and signing the user out.
    const newToken = await refreshSession();
    if (newToken) {
      original.headers.set('Authorization', `Bearer ${newToken}`);
      const retried = await options.fetch(original);
      if (retried.status !== 401) {
        return retried;
      }
    }
    await handleUnauthorized();
    return response;
  },
  onError({ id }) {
    replayableRequests.delete(id);
  },
};

export const apiClient = createClient<paths>({ baseUrl: env.apiBaseUrl });
apiClient.use(authMiddleware);
