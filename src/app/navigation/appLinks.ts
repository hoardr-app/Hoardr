import { createNavigationContainerRef, getActionFromState, getStateFromPath } from '@react-navigation/native';
import { linking, resolvePathAlias } from './linking';
import type { RootStackParamList } from './RootNavigator';

/** For navigating from outside a screen (e.g. a tapped push notification). */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/**
 * Notifications (in-app and push) carry an app link like
 * "hoardr://posts/123". Returns the in-app path ("/posts/123") to hand to
 * React Navigation's linkTo, or null for anything that isn't one of our links
 * — links come from the server, so never follow arbitrary URLs. Short aliases
 * ("hoardr://matches") come back as their real path ("/discover/matches").
 */
export function pathFromAppLink(link: string): string | null {
  const prefix = linking.prefixes.find(p => link.startsWith(p));
  if (!prefix) return null;
  const path = link.slice(prefix.length).replace(/^\/+/, '');
  return path ? resolvePathAlias(`/${path}`) : null;
}

let pendingPath: string | null = null;

function navigateToPath(path: string) {
  const state = getStateFromPath(path, linking.config);
  if (!state) return;
  const action = getActionFromState(state, linking.config);
  if (action) navigationRef.dispatch(action);
}

/**
 * Opens an app link from anywhere. If navigation isn't ready yet (the app is
 * still starting from a tapped notification), it's opened as soon as
 * flushPendingAppLink() runs — RootNavigator calls it once the signed-in app
 * is showing.
 */
export function openAppLink(link: string) {
  const path = pathFromAppLink(link);
  if (!path) return;
  if (navigationRef.isReady()) navigateToPath(path);
  else pendingPath = path;
}

export function flushPendingAppLink() {
  if (!pendingPath || !navigationRef.isReady()) return;
  const path = pendingPath;
  pendingPath = null;
  navigateToPath(path);
}
