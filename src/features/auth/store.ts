import { create } from 'zustand';
import * as Keychain from 'react-native-keychain';
import { setAccessToken, setSessionRefresher, setUnauthorizedHandler } from '@shared/api/authToken';
import { apiClient } from '@shared/api/client';
import { queryClient } from '@shared/api/queryClient';
import { discardOutbox, setOutboxUser } from '@shared/offline/outbox';
import { signOutOfProviders } from './oauth';

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
};

type StoredSession = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};

type AuthStatus = 'hydrating' | 'signedOut' | 'signedIn';

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  refreshToken: string | null;
  hydrate: () => Promise<void>;
  signIn: (session: StoredSession) => Promise<void>;
  /** Trades the refresh token for a new session; resolves to the new access token, or null if that failed. */
  refresh: () => Promise<string | null>;
  /**
   * `discardUnsynced`: the user chose to throw away changes not yet synced.
   * Otherwise (e.g. session expired) they stay saved for when this user signs back in.
   */
  signOut: (options?: { discardUnsynced?: boolean }) => Promise<void>;
  /** Keeps the saved session's copy of the user in step with profile edits. */
  updateUser: (patch: Partial<Omit<AuthUser, 'id'>>) => Promise<void>;
};

const KEYCHAIN_SERVICE = 'hoardr.session';

type BeforeSignOut = () => Promise<void>;
const beforeSignOutHooks = new Set<BeforeSignOut>();

/**
 * Runs `hook` at the start of every sign-out, while the session is still
 * valid (e.g. to unregister this device from push). Failures are ignored —
 * signing out must always work. Returns an unsubscribe function.
 */
export function onBeforeSignOut(hook: BeforeSignOut): () => void {
  beforeSignOutHooks.add(hook);
  return () => beforeSignOutHooks.delete(hook);
}

/** Signing out mustn't hang on a slow or missing network. */
const BEFORE_SIGN_OUT_TIMEOUT_MS = 3000;

function runBeforeSignOutHooks() {
  const all = Promise.all([...beforeSignOutHooks].map(hook => hook().catch(() => undefined)));
  return Promise.race([all, new Promise<void>(resolve => setTimeout(() => resolve(), BEFORE_SIGN_OUT_TIMEOUT_MS))]);
}

// A hook's request can itself 401 (expired session), which triggers sign-out
// again — don't start a second one while the first is running.
let signingOut = false;

async function persistSession(session: StoredSession) {
  await Keychain.setGenericPassword('session', JSON.stringify(session), { service: KEYCHAIN_SERVICE });
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'hydrating',
  user: null,
  refreshToken: null,

  hydrate: async () => {
    try {
      const creds = await Keychain.getGenericPassword({ service: KEYCHAIN_SERVICE });
      if (!creds) {
        set({ status: 'signedOut' });
        return;
      }
      const session: StoredSession = JSON.parse(creds.password);
      setAccessToken(session.accessToken);
      void setOutboxUser(session.user.id);
      set({ status: 'signedIn', user: session.user, refreshToken: session.refreshToken });
    } catch {
      set({ status: 'signedOut' });
    }
  },

  signIn: async session => {
    await persistSession(session);
    setAccessToken(session.accessToken);
    void setOutboxUser(session.user.id);
    set({ status: 'signedIn', user: session.user, refreshToken: session.refreshToken });
  },

  refresh: async () => {
    const refreshToken = get().refreshToken;
    if (!refreshToken) return null;
    const { data, error } = await apiClient.POST('/auth/refresh', { body: { refreshToken } });
    if (error || !data) return null;
    await get().signIn(data);
    return data.accessToken;
  },

  signOut: async ({ discardUnsynced = false } = {}) => {
    if (signingOut) return;
    signingOut = true;
    try {
      await runBeforeSignOutHooks();
      if (discardUnsynced) await discardOutbox();
      await setOutboxUser(null);
      await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE });
      setAccessToken(null);
      set({ status: 'signedOut', user: null, refreshToken: null });
      // The cache is persisted to disk — don't leave one user's collection
      // around for whoever signs in next on this device.
      queryClient.clear();
      void signOutOfProviders();
    } finally {
      signingOut = false;
    }
  },

  updateUser: async patch => {
    const user = get().user;
    if (!user) return;
    const next = { ...user, ...patch };
    set({ user: next });
    const creds = await Keychain.getGenericPassword({ service: KEYCHAIN_SERVICE });
    if (creds) {
      const session: StoredSession = JSON.parse(creds.password);
      await persistSession({ ...session, user: next });
    }
  },
}));

// Wired here (not in shared/api) to keep the dependency direction
// feature -> shared, never the reverse. A 401 first triggers one silent
// refresh; only if that fails does the user get signed out, dropping the
// navigator back to the auth stack.
setSessionRefresher(() => useAuthStore.getState().refresh());
setUnauthorizedHandler(() => {
  if (useAuthStore.getState().status === 'signedIn') {
    void useAuthStore.getState().signOut();
  }
});
