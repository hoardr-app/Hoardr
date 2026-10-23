import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { PublicCollectionScreen } from './PublicCollectionScreen';

const navigation = { push: jest.fn(), setOptions: jest.fn() };

function renderScreen() {
  return renderWithProviders(
    <PublicCollectionScreen navigation={navigation as never} route={{ key: 'k', name: 'PublicCollection', params: { collectionId: 'col_ucs' } }} />,
  );
}

const collection = {
  id: 'col_ucs',
  userId: 'u_mira',
  name: 'UCS LEGO',
  visibility: 'public',
  isTradeable: true,
  itemKind: 'physical',
  itemCount: 1,
  totalEstimatedValue: 850,
  coverPhotoUrl: null,
  createdAt: '2026-01-01T00:00:00Z',
};

const falcon = {
  id: 'item_falcon',
  collectionId: 'col_ucs',
  title: 'Millennium Falcon UCS',
  conditionGrade: 'sealed',
  estimatedValue: 850,
  isOpenToTrade: true,
  tags: [],
  photos: [],
  createdAt: '2026-01-01T00:00:00Z',
};

beforeEach(() => navigation.push.mockClear());

test('browses the items read-only and opens one as a public item', async () => {
  mockApi({
    'GET /collections/{id}': { body: collection },
    'GET /collections/{id}/items': { body: { data: [falcon] } },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
  });
  const { findByRole, queryByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: /^Millennium Falcon UCS/ }));
  expect(navigation.push).toHaveBeenCalledWith('PublicItem', { itemId: 'item_falcon' });
  // Nothing to change on someone else's collection.
  expect(queryByRole('button', { name: 'Scan barcode' })).toBeNull();
  expect(queryByRole('button', { name: 'Edit collection' })).toBeNull();
});

test('a private (or deleted) collection says so', async () => {
  const notFound = { status: 404, body: { error: { code: 'not_found', message: 'Collection not found' } } };
  mockApi({
    'GET /collections/{id}': notFound,
    'GET /collections/{id}/items': notFound,
    'GET /collections/{id}/tag-categories': notFound,
  });
  const { findByText } = await renderScreen();

  expect(await findByText('This collection is private or no longer exists.')).toBeTruthy();
});
