import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { CollectionsScreen } from './CollectionsScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const collection = (id: string, name: string, extra = {}) => ({
  id,
  userId: 'u1',
  name,
  itemCount: 0,
  totalEstimatedValue: 0,
  coverPhotoUrl: null,
  createdAt: '2026-10-18T00:00:00Z',
  ...extra,
});

beforeEach(() => mockNavigate.mockClear());

test('lists collections with their size and value, and opens one', async () => {
  mockApi({
    'GET /collections': {
      body: {
        data: [
          collection('col_1', 'LEGO Star Wars', { itemCount: 1, totalEstimatedValue: 85 }),
          collection('col_2', 'Nintendo Switch Games', { itemCount: 2 }),
        ],
      },
    },
  });
  const { findByRole, getByRole } = await renderWithProviders(<CollectionsScreen />);

  await fireEvent.press(await findByRole('button', { name: 'LEGO Star Wars, 1 item · $85.00' }));
  expect(mockNavigate).toHaveBeenCalledWith('CollectionDetail', { collectionId: 'col_1' });

  expect(getByRole('button', { name: 'Nintendo Switch Games, 2 items' })).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'New collection' }));
  expect(mockNavigate).toHaveBeenCalledWith('CollectionForm');
});

test('a new user is guided to create their first collection', async () => {
  mockApi({ 'GET /collections': { body: { data: [] } } });
  const { findByText, getByRole } = await renderWithProviders(<CollectionsScreen />);

  expect(await findByText('Start your first collection')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Create a collection' }));
  expect(mockNavigate).toHaveBeenCalledWith('CollectionForm');
});

test('shows an error with retry when collections fail to load', async () => {
  let attempts = 0;
  mockApi({
    'GET /collections': () =>
      ++attempts === 1
        ? { status: 500, body: { error: { code: 'server_error', message: 'Server is having a moment' } } }
        : { body: { data: [collection('col_1', 'LEGO Star Wars')] } },
  });
  const { findByText, getByRole } = await renderWithProviders(<CollectionsScreen />);

  expect(await findByText('Server is having a moment')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Try again' }));
  expect(await findByText('LEGO Star Wars')).toBeTruthy();
});
