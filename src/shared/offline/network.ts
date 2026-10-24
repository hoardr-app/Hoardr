import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { focusManager, onlineManager } from '@tanstack/react-query';

// React Query's onlineManager is the single source of truth for "are we
// online": queries pause while offline (showing what's saved locally) and the
// outbox (./outbox.ts) flushes when it flips back to online.

function isOnline(state: NetInfoState) {
  // isInternetReachable is null until NetInfo has checked — don't treat
  // "unknown" as offline, or the app would start up in offline mode.
  return state.isConnected !== false && state.isInternetReachable !== false;
}

let wired = false;

export function wireOnlineManager() {
  if (wired) return;
  wired = true;
  onlineManager.setEventListener(setOnline => NetInfo.addEventListener(state => setOnline(isOnline(state))));
}

let focusWired = false;

/**
 * React Query's "window focus" = the app being in the foreground: coming
 * back to the app refetches whatever is on screen and stale (staleTime in
 * shared/api/queryClient.ts) — e.g. new posts and the unread-notification
 * badge.
 */
export function wireFocusManager() {
  if (focusWired) return;
  focusWired = true;
  focusManager.setEventListener(setFocused => {
    const sub = AppState.addEventListener('change', state => setFocused(state === 'active'));
    return () => sub.remove();
  });
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    callback => onlineManager.subscribe(callback),
    () => onlineManager.isOnline(),
  );
}
