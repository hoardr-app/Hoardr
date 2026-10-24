import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { ItemDetailScreen } from '../screens/ItemDetailScreen';

const navigation = { setOptions: jest.fn(), navigate: jest.fn(), popTo: jest.fn(), goBack: jest.fn() };

const lego = {
  id: 'col_1',
  userId: 'u1',
  name: 'LEGO Star Wars',
  visibility: 'public',
  isTradeable: true,
  itemKind: 'physical',
  itemCount: 1,
  totalEstimatedValue: 85,
  coverPhotoUrl: null,
  createdAt: '2026-10-18T00:00:00Z',
};

const xwing = {
  id: 'i1',
  collectionId: 'col_1',
  title: 'X-Wing',
  conditionGrade: 'sealed',
  estimatedValue: 85,
  isOpenToTrade: true,
  activeTradeId: null,
  tags: [],
  photos: [],
  createdAt: '2026-10-18T00:00:00Z',
};

function renderItem(item: object, collection: object = lego) {
  // The server's copy: once the edit syncs, the item is refetched.
  let current = item;
  const calls = mockApi({
    'GET /items/{id}': () => ({ body: current }),
    'GET /collections/{id}': { body: collection },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
    'PATCH /items/{id}': async request => {
      current = { ...current, ...(await request.json()) };
      return { body: current };
    },
  });
  const utils = renderWithProviders(<ItemDetailScreen navigation={navigation as never} route={{ key: 'k', name: 'ItemDetail', params: { itemId: 'i1' } }} />);
  return { calls, utils };
}

beforeEach(() => navigation.navigate.mockClear());

test('"Open to trade" can be switched right on the item (a local edit that syncs)', async () => {
  const { calls, utils } = renderItem(xwing);
  const { findByLabelText } = await utils;

  const toggle = await findByLabelText('Open to trade');
  expect(toggle.props.value).toBe(true);
  await fireEvent(toggle, 'valueChange', false);

  await waitFor(() => expect(calls.find(c => c.method === 'PATCH')?.body).toEqual({ isOpenToTrade: false }));
  expect((await findByLabelText('Open to trade')).props.value).toBe(false);
});

test('an item locked by an accepted trade says so and links to the trade', async () => {
  const { calls, utils } = renderItem({ ...xwing, activeTradeId: 't9' });
  const { findByLabelText, getByText, getByRole } = await utils;

  const toggle = await findByLabelText('Open to trade');
  expect(toggle.props.disabled).toBe(true);
  expect(getByText('In a trade')).toBeTruthy();
  expect(getByText('It’s part of an accepted trade, so it stays on offer until that trade is finished or cancelled.')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Open the trade' }));
  expect(navigation.navigate).toHaveBeenCalledWith('TradeDetail', { tradeId: 't9' });
  // Nor can it be deleted.
  expect(getByRole('button', { name: 'Delete item' }).props.accessibilityState).toMatchObject({ disabled: true });
  expect(getByText('It’s part of an accepted trade, so it can’t be deleted until that trade is finished or cancelled.')).toBeTruthy();
  expect(calls.some(c => c.method === 'PATCH')).toBe(false);
});

test('in a collection that is not open for trading there is no switch, just why', async () => {
  const { utils } = renderItem({ ...xwing, isOpenToTrade: false }, { ...lego, isTradeable: false });
  const { findByText, queryByLabelText } = await utils;

  expect(await findByText('This collection isn’t open for trading, so its items can’t be offered.')).toBeTruthy();
  expect(queryByLabelText('Open to trade')).toBeNull();
});
