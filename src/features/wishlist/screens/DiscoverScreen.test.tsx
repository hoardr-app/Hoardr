import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { tradeItem } from '@features/trades/testing';
import { want } from '../testing';
import { DiscoverScreen } from './DiscoverScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn() };
let mockRouteParams: { segment?: 'wants' | 'matches' } | undefined;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
  useRoute: () => ({ key: 'Discover', name: 'Discover', params: mockRouteParams }),
}));

beforeEach(() => {
  mockNavigation.navigate.mockClear();
  // Matches is the default segment; these tests are about the wishlist.
  mockRouteParams = { segment: 'wants' };
});

const wants = [
  want('w1', { title: 'Millennium Falcon', priority: 'high', matchCount: 1, notes: 'UCS only' }),
  want('w2', { title: 'Obsidian Flames ETB', catalogItemId: 'cat_etb' }),
  want('w3', { title: 'Super Metroid', priority: 'low' }),
];

test('groups the wishlist by priority and says what is up for trade', async () => {
  mockApi({ 'GET /wishlist': { body: { data: wants } } });
  const { findByRole, getByRole, getByLabelText, getByText } = await renderWithProviders(<DiscoverScreen />);

  expect(await findByRole('header', { name: 'Most wanted' })).toBeTruthy();
  expect(getByRole('header', { name: 'Wanted' })).toBeTruthy();
  expect(getByRole('header', { name: 'Nice to have' })).toBeTruthy();
  expect(getByLabelText('Millennium Falcon, High priority. 1 up for trade')).toBeTruthy();
  expect(getByLabelText('Super Metroid, Low priority. Nobody has it up for trade yet')).toBeTruthy();
  expect(getByText('UCS only')).toBeTruthy();

  await fireEvent.press(getByRole('button', { name: 'Add a want' }));
  expect(mockNavigation.navigate).toHaveBeenLastCalledWith('WantForm');
  await fireEvent.press(getByLabelText('Super Metroid, Low priority. Nobody has it up for trade yet'));
  expect(mockNavigation.navigate).toHaveBeenLastCalledWith('WantForm', { entryId: 'w3' });
});

test('an empty wishlist invites the first want', async () => {
  mockApi({ 'GET /wishlist': { body: { data: [] } } });
  const { findByText, getByRole } = await renderWithProviders(<DiscoverScreen />);

  expect(await findByText('What are you hunting for?')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Add your first want' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('WantForm');
});

test('long-press removes a want after confirming; it comes back if that fails', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(b => b.style === 'destructive')?.onPress?.();
  });
  let fail = true;
  mockApi({
    'GET /wishlist': { body: { data: wants } },
    'DELETE /wishlist/{id}': () => (fail ? { status: 500, body: { error: { code: 'boom', message: 'Server error' } } } : { status: 204 }),
  });
  const { findByLabelText, queryByLabelText } = await renderWithProviders(<DiscoverScreen />);
  const label = 'Super Metroid, Low priority. Nobody has it up for trade yet';

  await fireEvent(await findByLabelText(label), 'longPress');
  await waitFor(() => expect(alert).toHaveBeenCalledWith('Couldn’t remove it — please try again.'));
  expect(await findByLabelText(label)).toBeTruthy();

  fail = false;
  await fireEvent(await findByLabelText(label), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
  await waitFor(() => expect(queryByLabelText(label)).toBeNull());
  alert.mockRestore();
});

test('offline it shows the saved wishlist but not the add button', async () => {
  mockApi({ 'GET /wishlist': { body: { data: wants } } });
  const { findByText, queryByRole } = await renderWithProviders(<DiscoverScreen />);
  await findByText('Millennium Falcon');

  await act(async () => onlineManager.setOnline(false));
  expect(await findByText('You’re offline — you can look at your wishlist, but changes need an internet connection.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Add a want' })?.props.accessibilityState).toMatchObject({ disabled: true });
});

describe('matches', () => {
  beforeEach(() => {
    mockRouteParams = undefined;
  });

  const partner = (id: string, displayName: string) => ({ id, displayName, avatarUrl: null, ratingAverage: 4.5, ratingCount: 2, completedTradeCount: 3 });
  const matched = (item: ReturnType<typeof tradeItem>, wantTitle: string, extra = {}) => ({
    item,
    wishlistEntryId: `want_${item.id}`,
    wantTitle,
    matchKind: 'title',
    similarity: 0.77,
    ...extra,
  });
  const matches = [
    {
      user: partner('u_mira', 'Mira K.'),
      isMutual: true,
      theyHave: [matched(tradeItem('i_falcon', { title: 'LEGO Millennium Falcon UCS 75192' }), 'Millennium Falcon')],
      youHave: [matched(tradeItem('i_xwing', { title: 'LEGO Star Wars X-Wing Starfighter' }), 'X-Wing Starfighter')],
    },
    {
      user: partner('u_sam', 'Sam T.'),
      isMutual: false,
      theyHave: [matched(tradeItem('i_etb', { title: 'Obsidian Flames ETB' }), 'Obsidian Flames ETB', { matchKind: 'catalog', similarity: 1 })],
      youHave: [],
    },
  ];

  test('is the default segment: who has what you want and wants what you have, and why each item matched', async () => {
    mockApi({ 'GET /matches/suggested': { body: { data: matches } } });
    const { findByText, getByText, getByRole, getAllByRole, getAllByText } = await renderWithProviders(<DiscoverScreen />);

    expect(getByRole('radio', { name: 'Matches' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(await findByText('Mira K.')).toBeTruthy();
    expect(getAllByText('Mutual match')).toHaveLength(1);
    expect(getAllByRole('header', { name: 'Has 1 item you want' })).toHaveLength(2);
    expect(getByRole('header', { name: 'Wants 1 of your items' })).toBeTruthy();
    expect(getByText('Similar to your want “Millennium Falcon”')).toBeTruthy();
    expect(getByText('They want: X-Wing Starfighter')).toBeTruthy();
    expect(getByText('On your wishlist: Obsidian Flames ETB')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Open Mira K.’s profile' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('UserProfile', { userId: 'u_mira' });
    await fireEvent.press(getByRole('button', { name: 'LEGO Millennium Falcon UCS 75192, Good' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('PublicItem', { itemId: 'i_falcon' });
    await fireEvent.press(getByRole('button', { name: 'LEGO Star Wars X-Wing Starfighter, Good' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('ItemDetail', { itemId: 'i_xwing' });
    await fireEvent.press(getByRole('button', { name: 'My trade list' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('TradeList');

    // "Propose trade" starts the offer with what matched, on both sides.
    await fireEvent.press(getByRole('button', { name: 'Propose a trade to Mira K.' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('TradeComposer', { partnerId: 'u_mira', youGet: ['i_falcon'], youGive: ['i_xwing'] });
  });

  test('no matches yet points to adding a want', async () => {
    mockApi({ 'GET /matches/suggested': { body: { data: [] } } });
    const { findByText, getByRole } = await renderWithProviders(<DiscoverScreen />);

    expect(await findByText('No matches yet')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Add a want' }));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('WantForm');
  });

  test('a link can open the Wants segment', async () => {
    mockRouteParams = { segment: 'wants' };
    mockApi({ 'GET /wishlist': { body: { data: wants } } });
    const { getByRole } = await renderWithProviders(<DiscoverScreen />);

    expect(getByRole('radio', { name: 'Wants' }).props.accessibilityState).toMatchObject({ selected: true });
  });
});
