import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { UserProfileScreen } from './UserProfileScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const mira = (extra = {}) => ({
  id: 'u_mira',
  displayName: 'Mira K.',
  avatarUrl: null,
  bio: 'LEGO UCS sets.',
  followerCount: 3,
  followingCount: 1,
  postCount: 2,
  isFollowing: false,
  isMe: false,
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
});

const collection = {
  id: 'col_ucs',
  userId: 'u_mira',
  name: 'UCS LEGO',
  visibility: 'public',
  isTradeable: true,
  itemKind: 'physical',
  itemCount: 2,
  totalEstimatedValue: 1750,
  coverPhotoUrl: null,
  createdAt: '2026-01-01T00:00:00Z',
};

const trade = {
  id: 't1',
  partner: { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null },
  gave: [{ title: 'LEGO Slave I', photoUrl: null }],
  received: [{ title: 'LEGO Snowspeeder', photoUrl: null }],
  completedAt: '2026-10-01T00:00:00Z',
};

const want = {
  id: 'w1',
  catalogItemId: null,
  catalogItem: null,
  title: 'X-Wing Starfighter',
  priority: 'high',
  notes: 'Sealed only',
  matchCount: 1,
  createdAt: '2026-10-01T00:00:00Z',
};

function renderScreen() {
  return renderWithProviders(
    <UserProfileScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'UserProfile', params: { userId: 'u_mira' } }} />,
  );
}

beforeEach(() => {
  Object.values(mockNavigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

function mockProfileRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'GET /users/{id}': { body: mira() },
    'GET /users/{id}/collections': { body: { data: [collection] } },
    'GET /users/{id}/trades': { body: { data: [trade], nextCursor: null } },
    'GET /users/{id}/posts': { body: { data: [], nextCursor: null } },
    'GET /users/{id}/wishlist': { body: { data: [want] } },
    'GET /users/{id}/badges': { body: { data: [] } },
    ...extra,
  });
}

test('shows the profile, public collections and trade history; a collection opens read-only', async () => {
  mockProfileRoutes();
  const { findByText, getByText, getByRole } = await renderScreen();

  expect(await findByText('Mira K.')).toBeTruthy();
  expect(getByText('LEGO UCS sets.')).toBeTruthy();
  expect(getByRole('button', { name: '3 followers. Show list' })).toBeTruthy();
  expect(await findByText('Traded with Demo Collector')).toBeTruthy();

  await fireEvent.press(getByRole('button', { name: /^UCS LEGO, 2 items/ }));
  expect(mockNavigation.push).toHaveBeenCalledWith('PublicCollection', { collectionId: 'col_ucs' });

  await fireEvent.press(getByRole('button', { name: '3 followers. Show list' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('FollowList', { userId: 'u_mira', kind: 'followers' });
});

test('following updates the button and count right away', async () => {
  let resolveFollow: () => void = () => {};
  const calls = mockProfileRoutes({
    'PUT /users/{id}/follow': () =>
      new Promise(resolve => {
        resolveFollow = () => resolve({ body: mira({ isFollowing: true, followerCount: 4 }) });
      }),
  });
  const { findByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Follow Mira K.' }));
  // While the request is still in flight.
  try {
    expect(await findByRole('button', { name: 'Unfollow Mira K.' })).toBeTruthy();
    expect(await findByRole('button', { name: '4 followers. Show list' })).toBeTruthy();
  } finally {
    resolveFollow();
  }
  await waitFor(() => expect(calls.some(c => c.method === 'PUT' && c.path === '/users/u_mira/follow')).toBe(true));
});

test('a failed follow is rolled back', async () => {
  mockProfileRoutes({ 'PUT /users/{id}/follow': { status: 500, body: { error: { code: 'boom', message: 'Nope' } } } });
  const { findByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Follow Mira K.' }));

  expect(await findByRole('button', { name: 'Follow Mira K.' })).toBeTruthy();
  expect(await findByRole('button', { name: '3 followers. Show list' })).toBeTruthy();
});

test('your own profile offers "Edit profile" instead of Follow, and opens your own collection', async () => {
  mockApi({
    'GET /users/{id}': { body: mira({ id: 'u_demo', displayName: 'Demo Collector', isMe: true }) },
    'GET /users/{id}/collections': { body: { data: [{ ...collection, userId: 'u_demo' }] } },
    'GET /users/{id}/trades': { body: { data: [], nextCursor: null } },
    'GET /users/{id}/posts': { body: { data: [], nextCursor: null } },
  });
  const { findByRole, getByRole, queryByRole, getByText } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Edit profile' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('EditProfile');
  expect(queryByRole('button', { name: /^Follow/ })).toBeNull();
  expect(getByText('No completed trades yet.')).toBeTruthy();

  await fireEvent.press(getByRole('button', { name: /^UCS LEGO/ }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('CollectionDetail', { collectionId: 'col_ucs' });
});

test('an unknown user shows "no longer exists"', async () => {
  mockProfileRoutes({ 'GET /users/{id}': { status: 404, body: { error: { code: 'not_found', message: 'User not found' } } } });
  const { findByText } = await renderScreen();

  expect(await findByText('This collector no longer exists.')).toBeTruthy();
});

test('shows what they want, and how many of your items match', async () => {
  mockProfileRoutes();
  const { findByLabelText, getByRole } = await renderScreen();

  expect(await findByLabelText('X-Wing Starfighter, High priority. You have 1 that matches')).toBeTruthy();
  expect(getByRole('header', { name: 'Wants' })).toBeTruthy();
});

test('another collector can be offered a trade', async () => {
  mockProfileRoutes();
  const { findByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Propose a trade to Mira K.' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('TradeComposer', { partnerId: 'u_mira' });
});

test('no trade offers to someone you blocked', async () => {
  mockProfileRoutes({ 'GET /users/{id}': { body: mira({ isBlocked: true }) } });
  const { findByText, queryByRole } = await renderScreen();

  expect(await findByText('Mira K.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Propose a trade to Mira K.' })).toBeNull();
});

test('shows how others rated them, and the rating on each past trade', async () => {
  mockProfileRoutes({
    'GET /users/{id}': { body: mira({ ratingAverage: 4.5, ratingCount: 2, completedTradeCount: 3 }) },
    'GET /users/{id}/trades': { body: { data: [{ ...trade, rating: { score: 5, comment: 'Great packing!', createdAt: '2026-10-02T00:00:00Z' } }], nextCursor: null } },
  });
  const { findByLabelText, getByText, findByRole } = await renderScreen();

  expect(await findByLabelText('Rated 4.5 out of 5 from 2 ratings')).toBeTruthy();
  expect(getByText('3 trades')).toBeTruthy();
  expect(await findByRole('button', { name: /Demo Collector rated it 5 out of 5\.$/ })).toBeTruthy();
  expect(getByText('“Great packing!”')).toBeTruthy();
});

test('the ⋯ menu blocks them (after confirming); then the profile says so and offers Unblock', async () => {
  let blocked = false;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    // The menu, then the confirmation: both have "Block Mira K.".
    buttons?.find(b => b.text === 'Block Mira K.')?.onPress?.();
  });
  const calls = mockProfileRoutes({
    'GET /users/{id}': () => ({ body: mira({ isBlocked: blocked }) }),
    'PUT /users/{id}/block': () => {
      blocked = true;
      return { status: 204 };
    },
    'DELETE /users/{id}/block': () => {
      blocked = false;
      return { status: 204 };
    },
  });
  const { findByText, findByRole, queryByRole } = await renderScreen();
  await findByText('Mira K.');

  const { headerRight } = mockNavigation.setOptions.mock.lastCall[0];
  await act(() => headerRight().props.onPress());
  expect(alert.mock.calls[0][2]!.map(b => b.text)).toEqual(['Report Mira K.', 'Block Mira K.', 'Cancel']);
  await waitFor(() => expect(calls.some(c => c.method === 'PUT' && c.path === '/users/u_mira/block')).toBe(true));

  expect(await findByText('You’ve blocked Mira K. — you won’t see their posts, and neither of you can follow the other or offer a trade.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Follow Mira K.' })).toBeNull();
  await fireEvent.press(await findByRole('button', { name: 'Unblock Mira K.' }));
  await waitFor(() => expect(calls.some(c => c.method === 'DELETE')).toBe(true));
  expect(await findByRole('button', { name: 'Follow Mira K.' })).toBeTruthy();
  alert.mockRestore();
});

test('the ⋯ menu can report them', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(b => b.text === 'Report Mira K.')?.onPress?.();
  });
  mockProfileRoutes();
  const { findByText } = await renderScreen();
  await findByText('Mira K.');

  await act(() => mockNavigation.setOptions.mock.lastCall[0].headerRight().props.onPress());
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Report', {
    targetType: 'user',
    targetId: 'u_mira',
    subject: 'Mira K.',
    user: { id: 'u_mira', name: 'Mira K.' },
  });
  alert.mockRestore();
});

test('shows the badges they have earned; one opens its screen', async () => {
  mockProfileRoutes({
    'GET /users/{id}/badges': {
      body: {
        data: [
          {
            badge: { id: 'first_trade', name: 'First trade', description: 'Complete your first trade.', category: 'trading', target: 1 },
            earnedAt: '2026-10-01T00:00:00Z',
            progress: null,
          },
        ],
      },
    },
  });
  const { findByRole, getByText, queryByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'First trade, earned' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('BadgeDetail', { badgeId: 'first_trade', userId: 'u_mira' });
  expect(getByText('Badges')).toBeTruthy();
  // Someone else's list is only what they've earned — no "All badges".
  expect(queryByRole('button', { name: /^All badges/ })).toBeNull();
});
