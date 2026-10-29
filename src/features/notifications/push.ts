import { useEffect } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  type RemoteMessage,
} from '@react-native-firebase/messaging';
import { apiClient } from '@shared/api/client';
import { openAppLink, pathFromAppLink } from '@app/navigation/appLinks';
import { tradeKeys } from '@features/trades/api';
import { wishlistKeys } from '@features/wishlist/api';
import { onBeforeSignOut, useAuthStore } from '@features/auth/store';
import { badgeKeys } from '@features/badges/api';
import { eventKeys } from '@features/groups/api';
import { useBanner } from './banner';
import { notificationKeys } from './api';

// Push notifications via Firebase Cloud Messaging — the only thing Firebase
// is used for (docs/FRONTEND_PLAN.md §1.1). The server decides what to push;
// the app registers this device's token for the signed-in user, shows pushes
// that arrive while it's open, and opens a push's link when it's tapped.

const platform = Platform.OS === 'ios' ? 'ios' : 'android';

/** The token registered for the current session — unregistered on sign-out. */
let registeredToken: string | null = null;

/**
 * Asks for permission to show notifications. Android 13+ needs the runtime
 * POST_NOTIFICATIONS grant (Firebase's own requestPermission is deprecated
 * for that); older Android always allows it; iOS asks through Firebase.
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    if (typeof Platform.Version === 'number' && Platform.Version < 33) return true;
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  const status = await requestPermission(getMessaging());
  return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
}

async function registerToken(token: string) {
  const { error } = await apiClient.POST('/devices', { body: { token, platform } });
  if (error) throw error;
  registeredToken = token;
}

/** Registers this device for the signed-in user. Resolves false if notifications aren't allowed. */
export async function registerForPush(): Promise<boolean> {
  if (!(await ensureNotificationPermission())) return false;
  await registerToken(await getToken(getMessaging()));
  return true;
}

/**
 * Stops pushes to this device: the server forgets the token, and the token
 * itself is deleted, so a different account signing in on this device never
 * gets the previous user's notifications.
 */
export async function unregisterFromPush() {
  const token = registeredToken;
  registeredToken = null;
  if (token) {
    await apiClient.DELETE('/devices/{token}', { params: { path: { token } } });
  }
  await deleteToken(getMessaging());
}

onBeforeSignOut(unregisterFromPush);

const linkOf = (message: RemoteMessage) => (typeof message.data?.link === 'string' ? message.data.link : undefined);

/**
 * A push changes more than the inbox: one about a trade means the trade (its
 * box, the Trades badge) moved on; one about a match means new matches.
 */
function refreshForMessage(queryClient: QueryClient, message: RemoteMessage) {
  void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
  const link = linkOf(message);
  const path = link ? pathFromAppLink(link) : null;
  const tradeId = path?.match(/^\/trades\/([^/?]+)/)?.[1];
  if (tradeId) {
    void queryClient.invalidateQueries({ queryKey: tradeKeys.all });
    void queryClient.invalidateQueries({ queryKey: tradeKeys.trade(tradeId) });
  }
  if (path?.startsWith('/discover/matches')) void queryClient.invalidateQueries({ queryKey: wishlistKeys.matches });
  const myId = useAuthStore.getState().user?.id;
  if (path?.startsWith('/badges/') && myId) void queryClient.invalidateQueries({ queryKey: badgeKeys.user(myId) });
  // A new event or a reminder: the event and the lists it's in.
  if (path?.startsWith('/events/')) void queryClient.invalidateQueries({ queryKey: eventKeys.all });
}

function openMessage(message: RemoteMessage | null) {
  const link = message && linkOf(message);
  if (link) openAppLink(link);
}

/**
 * Mount once while signed in (MainTabNavigator): registers the device, keeps
 * the token current, shows pushes that arrive while the app is open, and
 * opens the link of a push the user tapped — including the one that launched
 * the app.
 */
export function usePushNotifications() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const messaging = getMessaging();
    // Registration failing (offline, no Play services on this device) only
    // means no pushes — the in-app inbox still works.
    registerForPush().catch(() => undefined);

    const unsubscribers = [
      onTokenRefresh(messaging, token => {
        registerToken(token).catch(() => undefined);
      }),
      onMessage(messaging, message => {
        refreshForMessage(queryClient, message);
        const { title, body } = message.notification ?? {};
        if (title) useBanner.getState().show({ title, body, link: linkOf(message) });
      }),
      // Tapped while the app was in the background.
      onNotificationOpenedApp(messaging, message => {
        refreshForMessage(queryClient, message);
        openMessage(message);
      }),
    ];
    // Tapped while the app wasn't running.
    getInitialNotification(messaging)
      .then(openMessage)
      .catch(() => undefined);

    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [queryClient]);
}
