import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { want } from '../testing';
import { WantThisButton } from './WantThisButton';

test('adds the item by its catalog entry, then says it is on the wishlist', async () => {
  let wants = [want('w1', { title: 'Something else' })];
  const calls = mockApi({
    'GET /wishlist': () => ({ body: { data: wants } }),
    'POST /wishlist': () => {
      const created = want('w2', { title: 'X-Wing', catalogItemId: 'cat_xwing' });
      wants = [...wants, created];
      return { status: 201, body: created };
    },
  });
  const { getByRole, findByLabelText } = await renderWithProviders(<WantThisButton title="LEGO X-Wing (sealed)" catalogItemId="cat_xwing" />);

  // Enabled once your wishlist has loaded (it has to know whether the item is already on it).
  await waitFor(() => expect(getByRole('button', { name: 'Want this' }).props.accessibilityState).toMatchObject({ disabled: false }));
  await fireEvent.press(getByRole('button', { name: 'Want this' }));
  expect(await findByLabelText('LEGO X-Wing (sealed) is on your wishlist')).toBeTruthy();
  await waitFor(() => expect(calls.find(c => c.method === 'POST')?.body).toMatchObject({ catalogItemId: 'cat_xwing', priority: 'normal' }));
});

test('an item without a catalog entry is already wanted when the titles match loosely', async () => {
  mockApi({ 'GET /wishlist': { body: { data: [want('w1', { title: 'earthbound snes' })] } } });
  const { findByLabelText, queryByRole } = await renderWithProviders(<WantThisButton title="EarthBound (SNES)" catalogItemId={null} />);

  expect(await findByLabelText('EarthBound (SNES) is on your wishlist')).toBeTruthy();
  expect(queryByRole('button', { name: 'Want this' })).toBeNull();
});
