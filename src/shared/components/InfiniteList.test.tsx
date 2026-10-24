import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { useCursorQuery } from '@shared/api/pagination';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { InfiniteList } from './InfiniteList';
import { Text } from './Text';

type Post = components['schemas']['Post'];

const post = (id: string): Post => ({
  id,
  author: { id: 'u1', displayName: 'Mira K.', avatarUrl: null },
  text: `Post ${id}`,
  photo: null,
  item: null,
  reactionCounts: { like: 0, love: 0, fire: 0, wow: 0 },
  myReaction: null,
  commentCount: 0,
  createdAt: '2026-10-23T10:00:00Z',
});

function Feed() {
  const query = useCursorQuery<Post>({
    queryKey: ['feed', 'everyone'],
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/feed', { params: { query: { scope: 'everyone', cursor } } });
      if (error) throw error;
      return data;
    },
  });
  return (
    <InfiniteList
      testID="feed"
      query={query}
      renderItem={({ item }) => <Text>{item.text}</Text>}
      skeleton={<Text>Loading posts</Text>}
      empty={{ title: 'No posts yet' }}
    />
  );
}

const cursorOf = (request: Request) => new URL(request.url).searchParams.get('cursor');

test('loads the next page with the cursor when scrolled to the end, and stops on the last page', async () => {
  const calls = mockApi({
    'GET /feed': request =>
      cursorOf(request) === 'c2' ? { body: { data: [post('3')], nextCursor: null } } : { body: { data: [post('1'), post('2')], nextCursor: 'c2' } },
  });
  const { findByText, getByTestId } = await renderWithProviders(<Feed />);

  await findByText('Post 2');
  await fireEvent(getByTestId('feed'), 'endReached');
  await findByText('Post 3');
  await fireEvent(getByTestId('feed'), 'endReached');

  expect(calls.map(c => c.path)).toEqual(['/feed', '/feed']);
});

test('shows the empty state when there is nothing', async () => {
  mockApi({ 'GET /feed': { body: { data: [], nextCursor: null } } });
  const { findByText } = await renderWithProviders(<Feed />);

  expect(await findByText('No posts yet')).toBeTruthy();
});

test('a failed first load offers a retry', async () => {
  let fail = true;
  mockApi({
    'GET /feed': () =>
      fail ? { status: 500, body: { error: { code: 'boom', message: 'Server is down' } } } : { body: { data: [post('1')], nextCursor: null } },
  });
  const { findByText, getByRole } = await renderWithProviders(<Feed />);

  await findByText('Server is down');
  fail = false;
  await fireEvent.press(getByRole('button', { name: 'Try again' }));
  expect(await findByText('Post 1')).toBeTruthy();
});

test('a failed next page keeps what is loaded and retries just that page', async () => {
  let failPage2 = true;
  mockApi({
    'GET /feed': request => {
      if (cursorOf(request) !== 'c2') return { body: { data: [post('1')], nextCursor: 'c2' } };
      return failPage2 ? { status: 500, body: { error: { code: 'boom', message: 'Nope' } } } : { body: { data: [post('2')], nextCursor: null } };
    },
  });
  const { findByText, getByTestId, getByRole, getByText } = await renderWithProviders(<Feed />);

  await findByText('Post 1');
  await fireEvent(getByTestId('feed'), 'endReached');
  await findByText('Couldn’t load more.');
  expect(getByText('Post 1')).toBeTruthy();

  failPage2 = false;
  await fireEvent.press(getByRole('button', { name: 'Try again' }));
  expect(await findByText('Post 2')).toBeTruthy();
});
