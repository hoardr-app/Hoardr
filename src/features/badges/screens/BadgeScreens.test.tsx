import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import type { UserBadge } from '../api';
import { BadgesScreen } from './BadgesScreen';
import { BadgeDetailScreen } from './BadgeDetailScreen';

const navigation = { push: jest.fn(), setOptions: jest.fn() };

const userBadge = (id: string, name: string, extra: Partial<UserBadge> & { target?: number } = {}): UserBadge => {
  const { target = 1, ...rest } = extra;
  return {
    badge: { id, name, description: `How to earn ${name}`, category: 'collecting', target },
    earnedAt: null,
    progress: null,
    ...rest,
  };
};

const MY_BADGES = [
  userBadge('first_item', 'First find', { earnedAt: '2026-10-01T10:00:00Z', progress: 1 }),
  userBadge('items_10', 'Shelf starter', { target: 10, progress: 9 }),
  userBadge('first_event', 'See you there', { progress: 0 }),
];

beforeEach(() => {
  navigation.push.mockClear();
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

test('your badges: earned, then still to earn with progress; opens one', async () => {
  mockApi({ 'GET /users/{id}/badges': { body: { data: MY_BADGES } } });
  const { findByText, getByText, getByRole } = await renderWithProviders(
    <BadgesScreen navigation={navigation as never} route={{ key: 'k', name: 'Badges', params: { userId: 'u_demo' } }} />,
  );

  expect(await findByText('Earned')).toBeTruthy();
  expect(getByText('Still to earn')).toBeTruthy();
  expect(getByRole('button', { name: 'First find, earned' })).toBeTruthy();
  expect(getByRole('button', { name: 'See you there, not earned yet' })).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Shelf starter, not earned yet, 9 of 10' }));
  expect(navigation.push).toHaveBeenCalledWith('BadgeDetail', { badgeId: 'items_10', userId: 'u_demo' });
});

test('a badge you are working towards shows how far along you are', async () => {
  mockApi({ 'GET /users/{id}/badges': { body: { data: MY_BADGES } } });
  const { findByText, getByLabelText, getByText } = await renderWithProviders(
    <BadgeDetailScreen navigation={navigation as never} route={{ key: 'k', name: 'BadgeDetail', params: { badgeId: 'items_10' } }} />,
  );

  expect(await findByText('Shelf starter')).toBeTruthy();
  expect(getByText('Have 10 items in your collections.')).toBeTruthy();
  expect(getByText('Not earned yet')).toBeTruthy();
  expect(getByLabelText('Progress: 9 of 10')).toBeTruthy();
});

test('someone else’s badge shows when it was earned; unknown badges use the server’s text', async () => {
  const calls = mockApi({
    'GET /users/{id}/badges': {
      body: { data: [userBadge('brand_new', 'Brand new badge', { earnedAt: '2026-10-05T10:00:00Z' })] },
    },
  });
  const { findByText, getByText } = await renderWithProviders(
    <BadgeDetailScreen
      navigation={navigation as never}
      route={{ key: 'k', name: 'BadgeDetail', params: { badgeId: 'brand_new', userId: 'u_mira' } }}
    />,
  );

  expect(await findByText('Brand new badge')).toBeTruthy();
  expect(getByText('How to earn Brand new badge')).toBeTruthy();
  expect(getByText(/^Earned /)).toBeTruthy();
  expect(calls[0].path).toBe('/users/u_mira/badges');
});

test('a badge that no longer exists says so', async () => {
  mockApi({ 'GET /users/{id}/badges': { body: { data: MY_BADGES } } });
  const { findByText } = await renderWithProviders(
    <BadgeDetailScreen navigation={navigation as never} route={{ key: 'k', name: 'BadgeDetail', params: { badgeId: 'gone' } }} />,
  );
  expect(await findByText('This badge doesn’t exist (any more).')).toBeTruthy();
});
