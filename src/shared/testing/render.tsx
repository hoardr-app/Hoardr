/* eslint-env jest */
import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import { isFlushing, resetOutboxForTests, useOutboxStore } from '@shared/offline/outbox';

let activeClients: QueryClient[] = [];
let onClientCreated: ((client: QueryClient) => void) | null = null;

/** Lets a feature hook its own setup (e.g. offline sync) onto each test's query client. */
export function setTestQueryClientHook(hook: ((client: QueryClient) => void) | null) {
  onClientCreated = hook;
}

beforeEach(() => {
  resetOutboxForTests();
  onlineManager.setOnline(true);
});

// Mutations invalidate queries and the outbox syncs in the background, and
// those can finish after a test's last assertion — React then warns about
// updates outside act(). Let everything settle before the test is torn down.
afterEach(async () => {
  const clients = activeClients;
  activeClients = [];
  await waitFor(() => {
    expect(isFlushing()).toBe(false);
    expect(useOutboxStore.getState().status === 'syncing').toBe(false);
    expect(clients.every(c => c.isFetching() === 0 && c.isMutating() === 0)).toBe(true);
  });
  resetOutboxForTests();
});

/** Renders with a fresh, non-retrying query client and the theme. gcTime: Infinity
 * stops React Query scheduling cache-GC timers that keep Jest from exiting. */
export function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  activeClients.push(queryClient);
  onClientCreated?.(queryClient);
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );
}
