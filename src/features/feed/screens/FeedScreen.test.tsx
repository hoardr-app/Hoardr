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
  const { findByText, getByText, getByRole, getByLabelText } = await renderWithProviders(<FeedScreen />);

  await fireEvent.press(await findByText('Falcon is open for trade'));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('PostDetail', { postId: 'p1' });
  expect(getByText('5m')).toBeTruthy();
  expect(getByLabelText('3 reactions')).toBeTruthy();
  expect(getByText('❤️ 2')).toBeTruthy();
  expect(getByText('3 comments')).toBeTruthy();

  // Someone else's item opens read-only.
  await fireEvent.press(getByRole('link', { name: 'About Millennium Falcon UCS. Open item' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('PublicItem', { itemId: 'item_falcon' });
  await fireEvent.press(getByRole('button', { name: 'Open Mira K.’s profile' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('UserProfile', { userId: 'u_mira' });
});

test('an empty following feed points to everyone’s posts', async () => {
  const calls = mockApi({
    'GET /feed': request =>
      scopeOf(request) === 'everyone' ? { body: { data: [post('p9', { text: 'From a stranger' })], nextCursor: null } } : { body: { data: [], nextCursor: null } },
  });
  const { findByRole, findByText } = await renderWithProviders(<FeedScreen />);

  await fireEvent.press(await findByRole('button', { name: 'See everyone’s posts' }));

  expect(await findByText('From a stranger')).toBeTruthy();
  expect(calls.map(c => c.path)).toEqual(['/feed', '/feed']);
});

test('your own linked item opens your own item screen', async () => {
  mockApi({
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
