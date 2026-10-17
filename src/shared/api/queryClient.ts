import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Read-cache offline support only: lets a user see last-known-good data with
// no connection. This does NOT queue offline writes/mutations yet — that's a
// deliberate scope cut for the foundations milestone (see
// docs/FRONTEND_PLAN.md §1.6); revisit if usage shows it's needed.

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 2,
    },
  },
});

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'hoardr-query-cache',
});
