import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { UserSearchScreen } from './UserSearchScreen';

const navigation = { push: jest.fn(), setOptions: jest.fn() };

beforeEach(() => {
  navigation.push.mockClear();
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

test('searches by name (debounced) and opens a result', async () => {
  const calls = mockApi({
    'GET /users': request => {
      const q = new URL(request.url).searchParams.get('q');
      return { body: { data: q === 'mira' ? [{ id: 'u_mira', displayName: 'Mira K.', avatarUrl: null, isFollowing: true }] : [], nextCursor: null } };
    },
  });
  const { getByLabelText, findByRole, getByText } = await renderWithProviders(
    <UserSearchScreen navigation={navigation as never} route={{ key: 'k', name: 'UserSearch' }} />,
  );

  expect(getByText('Search for collectors by name.')).toBeTruthy();
  await fireEvent.changeText(getByLabelText('Search by name'), 'm');
  await fireEvent.changeText(getByLabelText('Search by name'), 'mira');

  // Waits out the debounce (and a slow CI machine).
  await fireEvent.press(await findByRole('button', { name: 'Mira K.' }, { timeout: 4000 }));
  expect(navigation.push).toHaveBeenCalledWith('UserProfile', { userId: 'u_mira' });
  // Already followed: offers to unfollow.
  expect(await findByRole('button', { name: 'Unfollow Mira K.' })).toBeTruthy();
  // Typing quickly doesn't fire a request per keystroke.
  expect(calls.map(c => new URL(`http://x${c.path}`).pathname)).toEqual(['/users']);
});

test('says so when nobody matches', async () => {
  mockApi({ 'GET /users': { body: { data: [], nextCursor: null } } });
  const { getByLabelText, findByText } = await renderWithProviders(
    <UserSearchScreen navigation={navigation as never} route={{ key: 'k', name: 'UserSearch' }} />,
  );

  await fireEvent.changeText(getByLabelText('Search by name'), 'zzz');
  expect(await findByText('Nobody found for “zzz”.', {}, { timeout: 4000 })).toBeTruthy();
});
