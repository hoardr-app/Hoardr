import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { tradeItem } from '../testing';
import { TradeListScreen } from './TradeListScreen';

const navigation = { navigate: jest.fn(), push: jest.fn() };

function renderScreen() {
  return renderWithProviders(<TradeListScreen navigation={navigation as never} route={{ key: 'k', name: 'TradeList' }} />);
}

beforeEach(() => Object.values(navigation).forEach(fn => fn.mockClear()));

test('lists what you have open to trade; items locked in a trade say so', async () => {
  mockApi({
    'GET /me/tradeable-items': {
      body: { data: [tradeItem('i1', { title: 'X-Wing', estimatedValue: 85 }), tradeItem('i2', { title: 'Zelda', isAvailable: false })] },
    },
  });
  const { findByRole, getByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'X-Wing, Good, worth about $85.00' }));
  expect(navigation.push).toHaveBeenCalledWith('ItemDetail', { itemId: 'i1' });
  expect(getByRole('button', { name: 'Zelda, Good, In a trade' })).toBeTruthy();
});

test('an empty trade list points to the collections', async () => {
  mockApi({ 'GET /me/tradeable-items': { body: { data: [] } } });
  const { findByText, getByRole } = await renderScreen();

  expect(await findByText('Nothing on offer yet')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Go to my collections' }));
  expect(navigation.navigate).toHaveBeenCalledWith('Main', { screen: 'Collection' });
});
