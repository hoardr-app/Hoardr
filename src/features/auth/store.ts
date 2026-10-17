import { create } from 'zustand';
import * as Keychain from 'react-native-keychain';
import { setAccessToken, setUnauthorizedHandler } from '@shared/api/authToken';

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
  signOut: () => Promise<void>;
};

const KEYCHAIN_SERVICE = 'hoardr.session';

export const useAuthStore = create<AuthState>(set => ({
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
      set({ status: 'signedIn', user: session.user, refreshToken: session.refreshToken });
    } catch {
      set({ status: 'signedOut' });
    }
  },

  signIn: async session => {
    await Keychain.setGenericPassword('session', JSON.stringify(session), { service: KEYCHAIN_SERVICE });
    setAccessToken(session.accessToken);
    set({ status: 'signedIn', user: session.user, refreshToken: session.refreshToken });
  },

  signOut: async () => {
    await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE });
    setAccessToken(null);
    set({ status: 'signedOut', user: null, refreshToken: null });
  },
}));

// A 401 from any request means the session is no longer valid — sign out so
// the navigator drops back to the auth stack. Wired here (not in shared/api)
// to keep the dependency direction feature -> shared, never the reverse.
setUnauthorizedHandler(() => {
  void useAuthStore.getState().signOut();
});
