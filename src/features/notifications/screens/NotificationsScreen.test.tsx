import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { NotificationBell } from '../components/NotificationBell';
import { NotificationsScreen } from './NotificationsScreen';

const mockLinkTo = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useLinkTo: () => mockLinkTo,
}));

const navigation = { setOptions: jest.fn() };

const notification = (id: string, extra = {}) => ({
  id,
  type: 'post_reaction',
  actor: { id: 'u_mira', displayName: 'Mira K.', avatarUrl: null },
  postId: 'p1',
  reaction: 'fire',
  preview: 'Finally got the X-Wing',
  link: 'hoardr://posts/p1',
  readAt: null,
  createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  ...extra,
});

function renderScreen() {
  return renderWithProviders(<NotificationsScreen navigation={navigation as never} route={{ key: 'k', name: 'Notifications' }} />);
}

beforeEach(() => {
  mockLinkTo.mockClear();
  navigation.setOptions.mockClear();
});

test('words each kind, marks everything read on open but keeps the new ones highlighted', async () => {
  const calls = mockApi({
    'GET /notifications': {
      body: {
        data: [
          notification('n1'),
          notification('n2', { type: 'post_comment', reaction: null, preview: 'What did you pay?', actor: { id: 'u_jonas', displayName: 'Jonas P.', avatarUrl: null } }),
          notification('n3', { type: 'new_follower', postId: null, reaction: null, preview: null, link: 'hoardr://users/u_ana', readAt: '2026-10-01T00:00:00Z', actor: { id: 'u_ana', displayName: 'Ana R.', avatarUrl: null } }),
        ],
        nextCursor: null,
      },
    },
    'POST /notifications/read': { body: { count: 0 } },
  });
  const { findByRole, getByRole } = await renderScreen();

  expect(await findByRole('button', { name: 'Unread. Mira K. reacted 🔥 to your post. 10 minutes ago' })).toBeTruthy();
  expect(getByRole('button', { name: 'Unread. Jonas P. commented on your post. “What did you pay?”. 10 minutes ago' })).toBeTruthy();
  expect(getByRole('button', { name: 'Ana R. started following you. 10 minutes ago' })).toBeTruthy();

  await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.path === '/notifications/read')).toBe(true));
  expect(calls.find(c => c.method === 'POST')?.body).toEqual({});
  // Still highlighted while you look at them.
  expect(getByRole('button', { name: /^Unread\. Mira K\./ })).toBeTruthy();
});

test('tapping one or "Mark all read" ends the highlight right away', async () => {
  mockApi({
    'GET /notifications': { body: { data: [notification('n1'), notification('n2', { preview: 'Second' })], nextCursor: null } },
    'POST /notifications/read': { body: { count: 0 } },
  });
  const { findAllByRole, queryAllByRole } = await renderScreen();
  await waitFor(async () => expect(await findAllByRole('button', { name: /^Unread\./ })).toHaveLength(2));

  await fireEvent.press((await findAllByRole('button', { name: /^Unread\./ }))[0]);
  await waitFor(() => expect(queryAllByRole('button', { name: /^Unread\./ })).toHaveLength(1));

  const { headerRight } = navigation.setOptions.mock.lastCall[0];
  await act(() => headerRight().props.onPress());
  expect(queryAllByRole('button', { name: /^Unread\./ })).toHaveLength(0);
});

test('tapping one opens what it is about', async () => {
  mockApi({
    'GET /notifications': { body: { data: [notification('n3', { type: 'new_follower', link: 'hoardr://users/u_ana', readAt: '2026-10-01T00:00:00Z' })], nextCursor: null } },
  });
  const { findByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: /started following you/ }));
  expect(mockLinkTo).toHaveBeenCalledWith('/users/u_ana');
});

test('links that aren’t ours are not followed', async () => {
  mockApi({
    'GET /notifications': { body: { data: [notification('n1', { link: 'https://evil.example', readAt: '2026-10-01T00:00:00Z' })], nextCursor: null } },
  });
  const { findByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: /reacted/ }));
  expect(mockLinkTo).not.toHaveBeenCalled();
});

test('the bell shows the unread count', async () => {
  mockApi({ 'GET /notifications/unread-count': { body: { count: 3 } } });
  const onPress = jest.fn();
  const { findByRole, getByText } = await renderWithProviders(<NotificationBell onPress={onPress} />);

  await fireEvent.press(await findByRole('button', { name: 'Notifications, 3 unread' }));
  expect(onPress).toHaveBeenCalled();
  expect(getByText('3', { includeHiddenElements: true })).toBeTruthy();
});

test('trade and match notifications are worded, quoted where it helps, and open what they are about', async () => {
  const jonas = { id: 'u_jonas', displayName: 'Jonas P.', avatarUrl: null };
  const tradeNote = (id: string, extra: object) =>
    notification(id, { postId: null, reaction: null, preview: null, actor: jonas, tradeId: 't1', link: 'hoardr://trades/t1', readAt: '2026-10-01T00:00:00Z', ...extra });
  mockApi({
    'GET /notifications': {
      body: {
        data: [
          tradeNote('n1', { type: 'trade_offer_received', preview: 'Blastoise for your Charizard?' }),
          tradeNote('n2', { type: 'trade_rated', rating: 4, preview: 'Quick and friendly' }),
          tradeNote('n3', { type: 'trade_accepted' }),
          tradeNote('n4', { type: 'match_found', tradeId: null, preview: 'LEGO Millennium Falcon UCS', link: 'hoardr://matches' }),
          tradeNote('n5', { type: 'something_new' }),
        ],
        nextCursor: null,
      },
    },
  });
  const { findByRole, getByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Jonas P. sent you a trade offer. “Blastoise for your Charizard?”. 10 minutes ago' }));
  expect(mockLinkTo).toHaveBeenLastCalledWith('/trades/t1');
  expect(getByRole('button', { name: 'Jonas P. rated your trade 4 out of 5. “Quick and friendly”. 10 minutes ago' })).toBeTruthy();
  expect(getByRole('button', { name: 'Jonas P. accepted your trade offer — confirm when their items arrive. 10 minutes ago' })).toBeTruthy();

  await fireEvent.press(getByRole('button', { name: 'Jonas P. has something on your wishlist up for trade. “LEGO Millennium Falcon UCS”. 10 minutes ago' }));
  expect(mockLinkTo).toHaveBeenLastCalledWith('/discover/matches');
  // A kind this app version doesn't know yet still shows and opens.
  await fireEvent.press(getByRole('button', { name: 'New activity from Jonas P.. 10 minutes ago' }));
  expect(mockLinkTo).toHaveBeenLastCalledWith('/trades/t1');
});

test('a badge is worded with its translated name (or the server’s for one this version doesn’t know)', async () => {
  const me = { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null };
  const badge = (id: string, badgeId: string, preview: string) =>
    notification(id, { type: 'badge_earned', actor: me, postId: null, reaction: null, badgeId, preview, link: `hoardr://badges/${badgeId}`, readAt: '2026-10-01T00:00:00Z' });
  mockApi({
    'GET /notifications': { body: { data: [badge('n1', 'first_event', 'See you there'), badge('n2', 'brand_new', 'Brand new badge')], nextCursor: null } },
  });
  const { findByRole, getByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'You earned a badge: See you there. 10 minutes ago' }));
  expect(mockLinkTo).toHaveBeenCalledWith('/badges/first_event');
  expect(getByRole('button', { name: 'You earned a badge: Brand new badge. 10 minutes ago' })).toBeTruthy();
});

test('event notifications quote the event and open it', async () => {
  const event = (id: string, type: string) =>
    notification(id, { type, postId: null, reaction: null, groupId: 'g_lego', eventId: 'e1', preview: 'UCS build night', link: 'hoardr://events/e1', readAt: '2026-10-01T00:00:00Z' });
  mockApi({ 'GET /notifications': { body: { data: [event('n1', 'event_created'), event('n2', 'event_reminder')], nextCursor: null } } });
  const { findByRole, getByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Mira K. planned an event in one of your groups. “UCS build night”. 10 minutes ago' }));
  expect(mockLinkTo).toHaveBeenCalledWith('/events/e1');
  expect(getByRole('button', { name: 'Coming up within a day — you’re going. “UCS build night”. 10 minutes ago' })).toBeTruthy();
});
