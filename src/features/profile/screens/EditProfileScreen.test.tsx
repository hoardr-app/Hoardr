import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { EditProfileScreen } from './EditProfileScreen';

const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

const me = (extra = {}) => ({
  id: 'u_demo',
  email: 'demo@hoardr.app',
  displayName: 'Demo Collector',
  avatarUrl: null,
  bio: null,
  trustScore: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
});

function renderScreen() {
  return renderWithProviders(<EditProfileScreen navigation={navigation as never} route={{ key: 'k', name: 'EditProfile' }} />);
}

beforeEach(() => {
  Object.values(navigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

test('saves name and bio, and the signed-in user picks up the new name', async () => {
  const calls = mockApi({
    'GET /me': { body: me() },
    'PATCH /me': request => request.json().then(body => ({ body: me(body) })),
  });
  const { findByDisplayValue, getByLabelText, getByRole } = await renderScreen();

  await fireEvent.changeText(await findByDisplayValue('Demo Collector'), 'Demo C.');
  await fireEvent.changeText(getByLabelText('About you (optional)'), '  Star Wars, mostly.  ');
  await fireEvent.press(getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  expect(calls.find(c => c.method === 'PATCH')?.body).toEqual({ displayName: 'Demo C.', bio: 'Star Wars, mostly.' });
  await waitFor(() => expect(useAuthStore.getState().user?.displayName).toBe('Demo C.'));
});

test('an empty bio is sent as null (clears it)', async () => {
  const calls = mockApi({
    'GET /me': { body: me({ bio: 'Old bio' }) },
    'PATCH /me': { body: me() },
  });
  const { findByDisplayValue, getByRole } = await renderScreen();

  await fireEvent.changeText(await findByDisplayValue('Old bio'), '   ');
  await fireEvent.press(getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(calls.find(c => c.method === 'PATCH')?.body).toEqual({ displayName: 'Demo Collector', bio: null }));
});

test('a blank name is rejected before anything is sent', async () => {
  const calls = mockApi({ 'GET /me': { body: me() } });
  const { findByDisplayValue, getByRole, findByText } = await renderScreen();

  await fireEvent.changeText(await findByDisplayValue('Demo Collector'), '  ');
  await fireEvent.press(getByRole('button', { name: 'Save' }));

  expect(await findByText('Enter a name')).toBeTruthy();
  expect(calls.some(c => c.method === 'PATCH')).toBe(false);
});
