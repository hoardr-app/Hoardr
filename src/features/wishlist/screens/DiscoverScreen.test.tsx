import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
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
  mockRouteParams = undefined;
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

test('a link can open the Matches segment', async () => {
  mockRouteParams = { segment: 'matches' };
  mockApi({ 'GET /wishlist': { body: { data: wants } } });
  const { getByRole } = await renderWithProviders(<DiscoverScreen />);

  expect(getByRole('radio', { name: 'Matches' }).props.accessibilityState).toMatchObject({ selected: true });
});
