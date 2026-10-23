import { QueryClient, defaultShouldDehydrateQuery, type Query } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPages, trimToFirstPage } from './pagination';

// The persisted cache is the app's local copy of the user's data, not a
// throwaway cache: it's kept indefinitely (no gcTime/maxAge expiry) so
// collections are available offline however long it's been, and local edits
// are applied to it before they sync (see shared/offline/outbox.ts and
// features/collection/sync.ts). It's cleared on sign-out.

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: Infinity,
      retry: 2,
    },
  },
});

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'hoardr-query-cache',
});

/**
 * For queries that shouldn't be saved to the device — other users'
 * profiles/collections: they'd pile up forever (no expiry) and go stale.
 * They're still cached in memory for the session, just with a normal gcTime.
 */
export const NOT_PERSISTED = { meta: { persist: false }, gcTime: 10 * 60 * 1000 } as const;

export function shouldPersistQuery(query: Query) {
  return defaultShouldDehydrateQuery(query) && query.meta?.persist !== false;
}

export const persistOptions = {
  persister: queryPersister,
  maxAge: Infinity,
  dehydrateOptions: {
    shouldDehydrateQuery: shouldPersistQuery,
    // Paged lists (feed, comments, …) are saved with their first page only:
    // enough to show something instantly offline / on launch.
    serializeData: (data: unknown) => (isPages(data) ? trimToFirstPage(data) : data),
  },
  // Bump when the shape of cached data changes (e.g. after an API contract
  // change), so an old saved copy isn't read as the new shape. Unsynced
  // changes are unaffected — they live in the outbox, not here.
  buster: 'v3-collection-settings',
};
