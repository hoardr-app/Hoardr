import React from 'react';
import { Text } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mockApi } from '@shared/testing/mockApi';
import { tradeKeys, useTrade } from './api';
import { trade } from './testing';

function Status() {
  const { data } = useTrade('t1');
  return <Text>{data?.ratings.partner ? 'rated' : 'not rated'}</Text>;
}

// Regression (found on the emulator): a trade cached seconds ago, then rated
// by the partner, opened from the notification and still showed "hasn't rated".
test('opening a trade asks the server even when the cached copy is brand new', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false, staleTime: 60 * 1000 } } });
  queryClient.setQueryData(tradeKeys.trade('t1'), trade('t1', { status: 'completed' }));
  const calls = mockApi({
    'GET /trades/{id}': { body: trade('t1', { status: 'completed', ratings: { you: null, partner: { score: 4, comment: null, createdAt: '2026-10-24T00:00:00Z' } } }) },
  });

  const { getByText } = await render(
    <QueryClientProvider client={queryClient}>
      <Status />
    </QueryClientProvider>,
  );

  expect(getByText('not rated')).toBeTruthy(); // the cached copy, right away
  await waitFor(() => expect(getByText('rated')).toBeTruthy());
  expect(calls.filter(c => c.path === '/trades/t1')).toHaveLength(1);
});
