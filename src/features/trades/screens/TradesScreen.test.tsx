import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { trade, tradeItem } from '../testing';
import { TradesScreen } from './TradesScreen';

const mockNavigation = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

beforeEach(() => mockNavigation.navigate.mockClear());

const page = (...data: unknown[]) => ({ body: { data, nextCursor: null } });

function mockBoxes() {
  return mockApi({
    'GET /trades/action-count': { body: { count: 1 } },
    'GET /trades': request => {
      const box = new URL(request.url).searchParams.get('box');
      if (box === 'action') return page(trade('t1', { updatedAt: new Date().toISOString() }));
      if (box === 'waiting') return page();
      return page(trade('t3', { status: 'completed', turn: null, needsYou: false, youGive: [tradeItem('i_tie', { title: 'TIE Fighter' })] }));
    },
  });
}

test('opens on what needs you, with the count; each trade opens its screen', async () => {
  mockBoxes();
  const { findByRole, findByText, getByRole } = await renderWithProviders(<TradesScreen />);

  expect((await findByRole('radio', { name: 'Needs you (1)' })).props.accessibilityState).toMatchObject({ selected: true });
  expect(await findByText('Charizard — Base Set 4/102 ↔ Blastoise — Base Set 2/102')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: /^Your turn\. Trade with Jonas P\./ }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('TradeDetail', { tradeId: 't1' });
});

test('switching boxes; an empty Waiting box points to matches', async () => {
  mockBoxes();
  const { findByRole, getByRole, findByText } = await renderWithProviders(<TradesScreen />);

  await fireEvent.press(await findByRole('radio', { name: 'Waiting' }));
  expect(await findByText('Nothing in progress')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Find trades' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Main', { screen: 'Discover', params: { segment: 'matches' } });

  await fireEvent.press(getByRole('radio', { name: 'Closed' }));
  expect(await findByText('TIE Fighter ↔ Blastoise — Base Set 2/102')).toBeTruthy();
  expect(getByRole('button', { name: /^Completed\. Trade with Jonas P\./ })).toBeTruthy();
});
