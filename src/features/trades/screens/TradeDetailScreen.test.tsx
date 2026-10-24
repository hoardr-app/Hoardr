import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { trade, tradeItem } from '../testing';
import { TradeDetailScreen } from './TradeDetailScreen';

const navigation = { push: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() };

function renderScreen() {
  return renderWithProviders(<TradeDetailScreen navigation={navigation as never} route={{ key: 'k', name: 'TradeDetail', params: { tradeId: 't1' } }} />);
}

beforeEach(() => navigation.push.mockClear());

test('shows who the trade is with, whose turn it is, the latest message and the terms', async () => {
  mockApi({ 'GET /trades/{id}': { body: trade('t1') } });
  const { findByText, getByText, getByLabelText, getByRole } = await renderScreen();

  expect(await findByText('Trade with Jonas P.')).toBeTruthy();
  expect(getByLabelText('Rated 4.5 out of 5 from 2 ratings')).toBeTruthy();
  expect(getByText('Your turn')).toBeTruthy();
  expect(getByText('Jonas P. wrote:')).toBeTruthy();
  expect(getByText('Blastoise for your Charizard?')).toBeTruthy();
  expect(getByRole('header', { name: 'You give to Jonas P., 1 item' })).toBeTruthy();
  expect(getByRole('header', { name: 'You get from Jonas P., 1 item' })).toBeTruthy();
});

test('items open as yours or theirs while the trade is open', async () => {
  mockApi({ 'GET /trades/{id}': { body: trade('t1') } });
  const { findByRole, getByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Charizard — Base Set 4/102, Good, worth about $350.00' }));
  expect(navigation.push).toHaveBeenLastCalledWith('ItemDetail', { itemId: 'i_charizard' });
  await fireEvent.press(getByRole('button', { name: 'Blastoise — Base Set 2/102, Good, worth about $220.00' }));
  expect(navigation.push).toHaveBeenLastCalledWith('PublicItem', { itemId: 'i_blastoise' });
  await fireEvent.press(getByRole('button', { name: 'Open Jonas P.’s profile' }));
  expect(navigation.push).toHaveBeenLastCalledWith('UserProfile', { userId: 'u_jonas' });
});

test('an open offer flags items that can no longer be traded; a closed trade does not link its items', async () => {
  const gone = tradeItem('i_gone', { title: 'Pikachu', isAvailable: false });
  mockApi({ 'GET /trades/{id}': { body: trade('t1', { youGive: [gone] }) } });
  const { findByText, unmount } = await renderScreen();
  expect(await findByText('No longer available')).toBeTruthy();
  await unmount();

  mockApi({ 'GET /trades/{id}': { body: trade('t1', { status: 'completed', turn: null, needsYou: false, expiresAt: null }) } });
  const second = await renderScreen();
  expect(await second.findByText('Completed')).toBeTruthy();
  expect(second.queryByRole('button', { name: /Charizard/ })).toBeNull();
});

test('a trade you are not part of (or that does not exist) says so', async () => {
  mockApi({ 'GET /trades/{id}': { status: 404, body: { error: { code: 'not_found', message: 'Trade not found' } } } });
  const { findByText } = await renderScreen();

  expect(await findByText('This trade isn’t available.')).toBeTruthy();
});
