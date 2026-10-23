import { useEffect } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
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
import { openAppLink } from '@app/navigation/appLinks';
import { onBeforeSignOut } from '@features/auth/store';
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
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
        const { title, body } = message.notification ?? {};
        if (title) useBanner.getState().show({ title, body, link: linkOf(message) });
      }),
      // Tapped while the app was in the background.
      onNotificationOpenedApp(messaging, message => {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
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
