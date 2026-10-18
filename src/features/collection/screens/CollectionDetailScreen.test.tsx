import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useCollectionUiStore } from '../store';
import { DEFAULT_VIEW_OPTIONS, tagSortKey } from '../itemView';
import { CollectionDetailScreen } from './CollectionDetailScreen';

type Props = React.ComponentProps<typeof CollectionDetailScreen>;

function setup() {
  const navigation = { setOptions: jest.fn(), navigate: jest.fn() };
  const route = { key: 'CollectionDetail-1', name: 'CollectionDetail', params: { collectionId: 'col_1' } } as Props['route'];
  const utils = renderWithProviders(<CollectionDetailScreen navigation={navigation as unknown as Props['navigation']} route={route} />);
  return { navigation, utils };
}

const lego = {
  id: 'col_1',
  userId: 'u1',
  name: 'LEGO Star Wars',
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
  photos: [],
  createdAt: '2026-10-18T00:00:00Z',
};

const stats = { itemCount: 1, totalEstimatedValue: 85, openToTradeCount: 1, completionPercent: null };

test("shows the collection's items and stats under its name", async () => {
  mockApi({
    'GET /collections/{id}': { body: lego },
    'GET /collections/{id}/items': { body: { data: [xwing] } },
    'GET /collections/{id}/stats': { body: stats },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
  });
  const { navigation, utils } = setup();
  const { findByLabelText, findByRole } = await utils;

  expect(await findByLabelText('Est. value: $85.00')).toBeTruthy();
  await waitFor(() => expect(navigation.setOptions).toHaveBeenCalledWith(expect.objectContaining({ title: 'LEGO Star Wars' })));

  await fireEvent.press(await findByRole('button', { name: 'X-Wing, Sealed, worth about $85.00, open to trade' }));
  expect(navigation.navigate).toHaveBeenCalledWith('ItemDetail', { itemId: 'i1' });
});

test('scanning and manual add both target this collection', async () => {
  mockApi({
    'GET /collections/{id}': { body: { ...lego, itemCount: 0 } },
    'GET /collections/{id}/items': { body: { data: [] } },
    'GET /collections/{id}/stats': { body: { ...stats, itemCount: 0 } },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
  });
  const { navigation, utils } = setup();
  const { findByText, getByRole } = await utils;

  expect(await findByText('No items yet')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Scan barcode' }));
  expect(navigation.navigate).toHaveBeenCalledWith('BarcodeScanner', { collectionId: 'col_1' });
  await fireEvent.press(getByRole('button', { name: 'Add manually' }));
  expect(navigation.navigate).toHaveBeenCalledWith('ItemForm', { collectionId: 'col_1' });
});

test('a deleted collection says so instead of offering a pointless retry', async () => {
  const notFound = { status: 404, body: { error: { code: 'not_found', message: 'Collection not found' } } };
  mockApi({
    'GET /collections/{id}': notFound,
    'GET /collections/{id}/items': notFound,
    'GET /collections/{id}/stats': notFound,
    'GET /collections/{id}/tag-categories': notFound,
  });
  const { utils } = setup();
  const { findByText, queryByRole } = await utils;

  expect(await findByText('This collection no longer exists.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('groups by one tag category and sorts by another (group by Pokémon, rarest first)', async () => {
  const pokemon = { id: 'pkmn', collectionId: 'col_1', name: 'Pokémon', values: [
    { id: 'charizard', label: 'Charizard', position: 0 },
    { id: 'pikachu', label: 'Pikachu', position: 1 },
  ] };
  const rarity = { id: 'rarity', collectionId: 'col_1', name: 'Rarity', values: [
    { id: 'common', label: 'Common', position: 0 },
    { id: 'ex', label: 'EX', position: 1 },
  ] };
  const card = (id: string, pkmn: string, rare: string) => ({
    ...xwing,
    id,
    title: id,
    estimatedValue: null,
    isOpenToTrade: false,
    tags: [{ categoryId: 'pkmn', valueId: pkmn }, { categoryId: 'rarity', valueId: rare }],
  });
  mockApi({
    'GET /collections/{id}': { body: lego },
    'GET /collections/{id}/items': {
      body: { data: [card('Pikachu (common)', 'pikachu', 'common'), card('Charizard ex', 'charizard', 'ex'), card('Pikachu ex', 'pikachu', 'ex')] },
    },
    'GET /collections/{id}/stats': { body: stats },
    'GET /collections/{id}/tag-categories': { body: { data: [pokemon, rarity] } },
  });
  useCollectionUiStore.getState().setViewOptions('col_1', {
    ...DEFAULT_VIEW_OPTIONS,
    groupBy: 'pkmn',
    sortBy: tagSortKey('rarity'),
    sortDirection: 'desc',
  });

  const { utils } = setup();
  const { findByRole, getByRole, getAllByRole, getAllByText } = await utils;

  // The toolbar shows the active settings, and each opens its picker.
  expect(await findByRole('button', { name: 'Group: Pokémon' })).toBeTruthy();
  expect(getByRole('button', { name: 'Sort: Rarity · EX first' })).toBeTruthy();
  expect(getByRole('button', { name: 'Filter: All' })).toBeTruthy();
  // Tags are visible on the cards themselves.
  expect(getAllByText('EX').length).toBeGreaterThanOrEqual(2);
  const order = getAllByRole(/header|button/)
    .map(el => el.props.accessibilityLabel ?? '')
    .filter((label: string) => /^(Charizard|Pikachu)/.test(label))
    .map((label: string) => label.split(',')[0]);
  expect(order).toEqual(['Charizard ex', 'Pikachu ex', 'Pikachu (common)']);
  // Each name shows as a section header and as a badge on its cards.
  expect(getAllByText('Charizard')).toHaveLength(2);
  expect(getAllByText('Pikachu')).toHaveLength(3);
});

test('the Sort button opens a sort picker that changes the order', async () => {
  const rarity = { id: 'rarity', collectionId: 'col_1', name: 'Rarity', values: [
    { id: 'common', label: 'Common', position: 0 },
    { id: 'ex', label: 'EX', position: 1 },
  ] };
  const card = (id: string, rare: string) => ({ ...xwing, id, title: id, estimatedValue: null, isOpenToTrade: false, tags: [{ categoryId: 'rarity', valueId: rare }] });
  mockApi({
    'GET /collections/{id}': { body: lego },
    'GET /collections/{id}/items': { body: { data: [card('Basic card', 'common'), card('Shiny card', 'ex')] } },
    'GET /collections/{id}/stats': { body: stats },
    'GET /collections/{id}/tag-categories': { body: { data: [rarity] } },
  });
  useCollectionUiStore.getState().setViewOptions('col_1', DEFAULT_VIEW_OPTIONS);
  const { utils } = setup();
  const { findByRole, getByRole, getAllByRole } = await utils;

  await fireEvent.press(await findByRole('button', { name: 'Sort: Date added · Newest first' }));
  await fireEvent.press(getByRole('radio', { name: 'Rarity' })); // defaults to rarest first
  await fireEvent.press(getByRole('button', { name: 'Done' }));

  expect(getByRole('button', { name: 'Sort: Rarity · EX first' })).toBeTruthy();
  const titles = getAllByRole('button')
    .map(el => (el.props.accessibilityLabel ?? '') as string)
    .filter(label => / card,/.test(label))
    .map(label => label.split(',')[0]);
  expect(titles).toEqual(['Shiny card', 'Basic card']);
});
