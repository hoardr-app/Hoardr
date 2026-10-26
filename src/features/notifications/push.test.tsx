import React from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { deleteToken, getInitialNotification, onMessage, onNotificationOpenedApp, onTokenRefresh, type RemoteMessage } from '@react-native-firebase/messaging';
import { setAccessToken } from '@shared/api/authToken';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { InAppBanner, useBanner } from './banner';
import { useTrade, useTradeActionCount } from '@features/trades/api';
import { trade } from '@features/trades/testing';
import { ensureNotificationPermission, usePushNotifications } from './push';

const mockOpenAppLink = jest.fn();
jest.mock('@app/navigation/appLinks', () => ({
  ...jest.requireActual('@app/navigation/appLinks'),
  openAppLink: (link: string) => mockOpenAppLink(link),
}));

function Harness() {
  usePushNotifications();
  return null;
}

const push = (extra: Partial<RemoteMessage> = {}) =>
  ({
    messageId: 'm1',
    notification: { title: 'Mira K.', body: 'reacted 🔥 to your post' },
    data: { link: 'hoardr://posts/p1', notificationId: 'n1' },
    ...extra,
  }) as RemoteMessage;

/** The callback the app registered with a mocked Firebase listener. */
const listenerOf = <T,>(fn: unknown) => jest.mocked(fn as jest.Mock).mock.calls.at(-1)![1] as T;

beforeEach(() => {
  mockOpenAppLink.mockClear();
  jest.mocked(deleteToken).mockClear();
  useBanner.getState().hide();
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' }, refreshToken: 'r' });
  setAccessToken('access-token');
});

test('registers this device’s token for the signed-in user, and re-registers when it changes', async () => {
  const calls = mockApi({ 'POST /devices': { status: 204 } });
  await renderWithProviders(<Harness />);

  await waitFor(() => expect(calls.find(c => c.method === 'POST')?.body).toEqual({ token: 'test-fcm-token', platform: Platform.OS }));

  await act(async () => listenerOf<(token: string) => void>(onTokenRefresh)('new-token'));
  await waitFor(() => expect(calls.filter(c => c.method === 'POST').map(c => (c.body as { token: string }).token)).toEqual(['test-fcm-token', 'new-token']));
});

test('a push while the app is open shows a banner that opens its link', async () => {
  mockApi({ 'POST /devices': { status: 204 } });
  const onOpen = jest.fn();
  const { findByRole } = await renderWithProviders(
    <>
      <Harness />
      <InAppBanner onOpen={onOpen} />
    </>,
  );

  await act(async () => listenerOf<(m: RemoteMessage) => void>(onMessage)(push()));
  await fireEvent.press(await findByRole('button', { name: 'Mira K.. reacted 🔥 to your post' }));

  expect(onOpen).toHaveBeenCalledWith('hoardr://posts/p1');
  expect(useBanner.getState().message).toBeNull();
});

test('tapping a push opens its link — from the background, and when it launched the app', async () => {
  mockApi({ 'POST /devices': { status: 204 } });
  jest.mocked(getInitialNotification).mockResolvedValueOnce(push({ data: { link: 'hoardr://users/u_ana' } }));
  await renderWithProviders(<Harness />);

  await waitFor(() => expect(mockOpenAppLink).toHaveBeenCalledWith('hoardr://users/u_ana'));
  await act(async () => listenerOf<(m: RemoteMessage) => void>(onNotificationOpenedApp)(push()));
  expect(mockOpenAppLink).toHaveBeenLastCalledWith('hoardr://posts/p1');
});

test('signing out unregisters the device before the session ends', async () => {
  const calls = mockApi({ 'POST /devices': { status: 204 }, 'DELETE /devices/{token}': { status: 204 } });
  await renderWithProviders(<Harness />);
  await waitFor(() => expect(calls.some(c => c.method === 'POST')).toBe(true));

  await act(async () => useAuthStore.getState().signOut());

  const unregister = calls.find(c => c.method === 'DELETE');
  expect(unregister?.path).toBe('/devices/test-fcm-token');
  // Sent while still signed in, so the server knows whose device it is.
  expect(unregister?.headers.get('Authorization')).toBe('Bearer access-token');
  expect(deleteToken).toHaveBeenCalled();
  expect(useAuthStore.getState().status).toBe('signedOut');
});

describe('Android permission', () => {
  afterEach(() => jest.restoreAllMocks());

  test('Android 13+ asks for POST_NOTIFICATIONS; a refusal means no registration', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    const request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);

    await expect(ensureNotificationPermission()).resolves.toBe(false);
    expect(request).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  });

  test('older Android needs no prompt', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(30);
    const request = jest.spyOn(PermissionsAndroid, 'request');

    await expect(ensureNotificationPermission()).resolves.toBe(true);
    expect(request).not.toHaveBeenCalled();
  });
});

test('a push about a trade refreshes that trade and the Trades badge, not just the inbox', async () => {
  const calls = mockApi({
    'POST /devices': { status: 204 },
    'GET /trades/{id}': { body: trade('t1') },
    'GET /trades/action-count': { body: { count: 1 } },
  });
  function TradeWatcher() {
    useTrade('t1');
    useTradeActionCount();
    return null;
  }
  await renderWithProviders(
    <>
      <Harness />
      <TradeWatcher />
    </>,
  );
  const gets = (path: string) => calls.filter(c => c.method === 'GET' && c.path === path).length;
  await waitFor(() => expect(gets('/trades/t1')).toBe(1));
  await waitFor(() => expect(gets('/trades/action-count')).toBe(1));

  await act(async () =>
    listenerOf<(m: RemoteMessage) => void>(onMessage)(
      push({ notification: { title: 'Jonas P. countered your trade offer' }, data: { link: 'hoardr://trades/t1', notificationId: 'n9' } }),
    ),
  );
  await waitFor(() => expect(gets('/trades/t1')).toBe(2));
  await waitFor(() => expect(gets('/trades/action-count')).toBe(2));
});
