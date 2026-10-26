import React from 'react';
import { Pressable, Text } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mockApi } from '@shared/testing/mockApi';
import type { Pages } from '@shared/api/pagination';
import { useSetBlocked } from './api';

const page = <T,>(...data: T[]): Pages<T> => ({ pages: [{ data, nextCursor: null }], pageParams: [undefined] });
const mira = { id: 'u_mira', displayName: 'Mira K.', avatarUrl: null };
const jonas = { id: 'u_jonas', displayName: 'Jonas P.', avatarUrl: null };

function BlockMira() {
  const setBlocked = useSetBlocked();
  return (
    <Pressable accessibilityRole="button" onPress={() => setBlocked.mutate({ userId: 'u_mira', blocked: true })}>
      <Text>Block</Text>
    </Pressable>
  );
}

test('blocking drops everything by that person from what is already on screen', async () => {
  mockApi({ 'PUT /users/{id}/block': { status: 204 } });
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  queryClient.setQueryData(['feed', 'everyone'], page({ id: 'p1', author: mira }, { id: 'p2', author: jonas }));
  queryClient.setQueryData(['posts', 'p2', 'comments'], page({ id: 'c1', author: mira }, { id: 'c2', author: jonas }));
  queryClient.setQueryData(['notifications', 'list'], page({ id: 'n1', actor: mira }, { id: 'n2', actor: jonas }));
  queryClient.setQueryData(['users', 'search', 'k'], page(mira, jonas));
  queryClient.setQueryData(['matches'], [{ user: mira }, { user: jonas }]);
  queryClient.setQueryData(['users', 'u_mira', 'profile'], { ...mira, isBlocked: false, isFollowing: true });

  const { getByRole } = await render(
    <QueryClientProvider client={queryClient}>
      <BlockMira />
    </QueryClientProvider>,
  );
  await fireEvent.press(getByRole('button'));

  const ids = (key: unknown[]) => queryClient.getQueryData<Pages<{ id: string }>>(key)!.pages[0].data.map(x => x.id);
  await waitFor(() => expect(ids(['feed', 'everyone'])).toEqual(['p2']));
  expect(ids(['posts', 'p2', 'comments'])).toEqual(['c2']);
  expect(ids(['notifications', 'list'])).toEqual(['n2']);
  expect(ids(['users', 'search', 'k'])).toEqual(['u_jonas']);
  expect(queryClient.getQueryData<{ user: { id: string } }[]>(['matches'])!.map(m => m.user.id)).toEqual(['u_jonas']);
  expect(queryClient.getQueryData(['users', 'u_mira', 'profile'])).toMatchObject({ isBlocked: true, isFollowing: false });
});
