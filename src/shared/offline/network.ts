import { useSyncExternalStore } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';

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

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    callback => onlineManager.subscribe(callback),
    () => onlineManager.isOnline(),
  );
}
