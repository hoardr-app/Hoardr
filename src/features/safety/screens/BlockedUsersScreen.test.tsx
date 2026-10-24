import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { BlockedUsersScreen } from './BlockedUsersScreen';

const navigation = { push: jest.fn() };

test('lists who you blocked; unblocking takes them off the list', async () => {
  let blocked = [{ id: 'u_sam', displayName: 'Sam T.', avatarUrl: null }];
  const calls = mockApi({
    'GET /me/blocks': () => ({ body: { data: blocked, nextCursor: null } }),
    'DELETE /users/{id}/block': () => {
      blocked = [];
      return { status: 204 };
    },
  });
  const { findByRole, findByText } = await renderWithProviders(
    <BlockedUsersScreen navigation={navigation as never} route={{ key: 'k', name: 'BlockedUsers' }} />,
  );

  await fireEvent.press(await findByRole('button', { name: 'Unblock Sam T.' }));
  await waitFor(() => expect(calls.some(c => c.method === 'DELETE' && c.path === '/users/u_sam/block')).toBe(true));
  expect(await findByText('Nobody blocked')).toBeTruthy();
});
