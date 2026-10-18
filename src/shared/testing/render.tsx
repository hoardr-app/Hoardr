/* eslint-env jest */
import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@shared/theme/ThemeProvider';

let activeClients: QueryClient[] = [];

// Mutations invalidate queries, and those refetches can land after a test's
// last assertion — React then warns about updates outside act(). Let them
// settle before the test is torn down.
afterEach(async () => {
  const clients = activeClients;
  activeClients = [];
  await waitFor(() => expect(clients.every(c => c.isFetching() === 0 && c.isMutating() === 0)).toBe(true));
});

/** Renders with a fresh, non-retrying query client and the theme. gcTime: Infinity
 * stops React Query scheduling cache-GC timers that keep Jest from exiting. */
export function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  activeClients.push(queryClient);
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );
}
