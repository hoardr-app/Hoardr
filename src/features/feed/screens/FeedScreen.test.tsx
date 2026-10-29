import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { post } from '../testing';
import { FeedScreen } from './FeedScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const scopeOf = (request: Request) => new URL(request.url).searchParams.get('scope');

beforeEach(() => {
  Object.values(mockNavigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

test('shows the following feed with reactions, comments and a linked item, and opens a post', async () => {
  mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
    'GET /feed': {
      body: {
        data: [
          post('p1', {
            text: 'Falcon is open for trade',
            reactionCounts: { like: 0, love: 2, fire: 1, wow: 0 },
            myReaction: 'love',
            commentCount: 3,
            item: { id: 'item_falcon', collectionId: 'col', title: 'Millennium Falcon UCS', conditionGrade: 'sealed', photoUrl: null },
          }),
        ],
        nextCursor: null,
      },
    },
  });
  const { findByText, getByText, getByRole } = await renderWithProviders(<FeedScreen />);

  await fireEvent.press(await findByText('Falcon is open for trade'));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('PostDetail', { postId: 'p1' });
  expect(getByText('5m')).toBeTruthy();
  expect(getByRole('button', { name: 'Love, 2 reactions' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(getByRole('button', { name: 'Fire, 1 reaction' }).props.accessibilityState).toMatchObject({ selected: false });
  expect(getByText('3 comments')).toBeTruthy();

  // Someone else's item opens read-only.
  await fireEvent.press(getByRole('link', { name: 'About Millennium Falcon UCS. Open item' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('PublicItem', { itemId: 'item_falcon' });
  await fireEvent.press(getByRole('button', { name: 'Open Mira K.’s profile' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('UserProfile', { userId: 'u_mira' });
});

test('an empty following feed points to everyone’s posts', async () => {
  const calls = mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
    'GET /feed': request =>
      scopeOf(request) === 'everyone' ? { body: { data: [post('p9', { text: 'From a stranger' })], nextCursor: null } } : { body: { data: [], nextCursor: null } },
  });
  const { findByRole, findByText } = await renderWithProviders(<FeedScreen />);

  await fireEvent.press(await findByRole('button', { name: 'See everyone’s posts' }));

  expect(await findByText('From a stranger')).toBeTruthy();
  expect(calls.map(c => c.path).filter(p => p === '/feed')).toEqual(['/feed', '/feed']);
});

test('your own linked item opens your own item screen', async () => {
  mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
    'GET /feed': {
      body: {
        data: [
          post('p2', {
            author: { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null },
            item: { id: 'item_xwing', collectionId: 'col', title: 'X-Wing', conditionGrade: null, photoUrl: null },
          }),
        ],
        nextCursor: null,
      },
    },
  });
  const { findByRole } = await renderWithProviders(<FeedScreen />);

  await fireEvent.press(await findByRole('link', { name: 'About X-Wing. Open item' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('ItemDetail', { itemId: 'item_xwing' });
});

test('a group post (on a profile) says which group and opens it', async () => {
  mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
    'GET /feed': { body: { data: [post('p3', { group: { id: 'g_lego', name: 'LEGO Star Wars Fans' } })], nextCursor: null } },
  });
  const { findByRole } = await renderWithProviders(<FeedScreen />);

  await fireEvent.press(await findByRole('link', { name: 'Posted in LEGO Star Wars Fans. Open the group' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('GroupDetail', { groupId: 'g_lego' });
});

describe('reacting', () => {
  const feedWith = (extra = {}) => ({ body: { data: [post('p1', extra)], nextCursor: null } });

  test('shows the reaction right away, then the server’s counts', async () => {
    let answer: () => void = () => {};
    const calls = mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
      'GET /feed': feedWith(),
      'PUT /posts/{id}/reaction': () =>
        new Promise(resolve => {
          // Someone else liked it meanwhile.
          answer = () => resolve({ body: { reactionCounts: { like: 0, love: 0, fire: 2, wow: 0 }, myReaction: 'fire' } });
        }),
    });
    const { findByRole } = await renderWithProviders(<FeedScreen />);

    await fireEvent.press(await findByRole('button', { name: 'Fire, 0 reactions' }));
    try {
      expect((await findByRole('button', { name: 'Fire, 1 reaction' })).props.accessibilityState).toMatchObject({ selected: true });
    } finally {
      answer();
    }
    expect(await findByRole('button', { name: 'Fire, 2 reactions' })).toBeTruthy();
    expect(calls.find(c => c.method === 'PUT')?.body).toEqual({ type: 'fire' });
  });

  test('tapping your current reaction takes it back', async () => {
    const calls = mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
      'GET /feed': feedWith({ reactionCounts: { like: 1, love: 0, fire: 0, wow: 0 }, myReaction: 'like' }),
      'DELETE /posts/{id}/reaction': { body: { reactionCounts: { like: 0, love: 0, fire: 0, wow: 0 }, myReaction: null } },
    });
    const { findByRole } = await renderWithProviders(<FeedScreen />);

    await fireEvent.press(await findByRole('button', { name: 'Like, 1 reaction' }));

    expect((await findByRole('button', { name: 'Like, 0 reactions' })).props.accessibilityState).toMatchObject({ selected: false });
    expect(calls.some(c => c.method === 'DELETE' && c.path === '/posts/p1/reaction')).toBe(true);
  });

  test('a failed reaction is rolled back', async () => {
    mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
      'GET /feed': feedWith(),
      'PUT /posts/{id}/reaction': { status: 500, body: { error: { code: 'boom', message: 'Nope' } } },
    });
    const { findByRole } = await renderWithProviders(<FeedScreen />);

    await fireEvent.press(await findByRole('button', { name: 'Wow, 0 reactions' }));

    expect((await findByRole('button', { name: 'Wow, 0 reactions' })).props.accessibilityState).toMatchObject({ selected: false });
  });
});
