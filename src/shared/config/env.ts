import { Platform } from 'react-native';

// `transform-inline-environment-variables` rewrites `process.env.X` at build
// time; there's no real `process` global at runtime, so no @types/node needed.
declare const process: { env: Record<string, string | undefined> };

// Points at the mock server by default (see mock-server/README.md). Swap this
// for the real backend's URL once it exists — nothing else in the app should
// need to change, since the mock server implements the same contract
// (mock-server/openapi.yaml). See docs/FRONTEND_PLAN.md §1.5.

const MOCK_SERVER_PORT = 4000;

function defaultApiBaseUrl(): string {
  if (Platform.OS === 'android') {
    // 10.0.2.2 is the Android emulator's alias for the host machine's localhost.
    return `http://10.0.2.2:${MOCK_SERVER_PORT}/api/v1`;
  }
  return `http://localhost:${MOCK_SERVER_PORT}/api/v1`;
}

export const env = {
  apiBaseUrl: process.env.API_BASE_URL || defaultApiBaseUrl(),
  // OAuth client IDs from the Google Cloud console (public identifiers, not
  // secrets). The *web* client ID is what makes Google issue an idToken the
  // backend can verify — the real backend must check the token's audience
  // against this same ID. The iOS one is only needed on iOS. Unset = the
  // Google button explains that sign-in isn't configured for this build.
  googleWebClientId:
    process.env.GOOGLE_WEB_CLIENT_ID || '214288095677-u31f4mm1e9msdlmtbll8iho154mepihs.apps.googleusercontent.com',
  googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID || null,
  // Where the server's share links point (ShareLink.url = <this>/<token>);
  // must match the backend's setting (the mock's SHARE_BASE_URL). The app
  // opens these links itself — once the domain really exists and verifies
  // the app (Android App Links / iOS Universal Links), also when tapped
  // outside the app. See docs/FRONTEND_PLAN.md, Phase D6.
  shareLinkBaseUrl: (process.env.SHARE_LINK_BASE_URL || 'https://hoardr.app/c').replace(/\/+$/, ''),
};
