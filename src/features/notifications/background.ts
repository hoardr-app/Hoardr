import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';

/**
 * Must run at startup, outside React (index.js). Our pushes are notification
 * messages: while the app is in the background or closed, the OS shows them
 * itself and a tap opens the app (handled in ./push.ts) — there's nothing to
 * do here, but Firebase expects a handler to be registered.
 */
export function registerBackgroundPushHandler() {
  setBackgroundMessageHandler(getMessaging(), async () => {});
}
