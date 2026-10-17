import createClient, { Middleware } from 'openapi-fetch';
import type { paths } from './generated/schema';
import { env } from '@shared/config/env';
import { getAccessToken, handleUnauthorized } from './authToken';

// Typed against mock-server/openapi.yaml today; repointing this at the real
// backend is a matter of regenerating `generated/schema.ts` from its
// /openapi.json (see `npm run api:codegen` and mock-server/README.md) and
// changing env.apiBaseUrl. No call sites should need to change if the
// contract matches.

const authMiddleware: Middleware = {
  async onRequest({ request }) {
    const token = await getAccessToken();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    return request;
  },
  async onResponse({ response }) {
    if (response.status === 401) {
      await handleUnauthorized();
    }
    return response;
  },
};

export const apiClient = createClient<paths>({ baseUrl: env.apiBaseUrl });
apiClient.use(authMiddleware);
