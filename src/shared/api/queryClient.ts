import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

export const persistOptions = {
  persister: queryPersister,
  maxAge: Infinity,
  // Bump when the shape of cached data changes (e.g. after an API contract
  // change), so an old saved copy isn't read as the new shape. Unsynced
  // changes are unaffected — they live in the outbox, not here.
  buster: 'v3-collection-settings',
};
