import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { ItemFormScreen } from './ItemFormScreen';

type Props = React.ComponentProps<typeof ItemFormScreen>;

function setup(params: Props['route']['params']) {
  const navigation = { setOptions: jest.fn(), replace: jest.fn(), goBack: jest.fn() };
  const route = { key: 'ItemForm-1', name: 'ItemForm', params } as Props['route'];
  const utils = renderWithProviders(<ItemFormScreen navigation={navigation as unknown as Props['navigation']} route={route} />);
  return { navigation, utils };
}

const lego = { id: 'col_1', userId: 'u1', name: 'LEGO Star Wars', itemCount: 0, totalEstimatedValue: 0, coverPhotoUrl: null, createdAt: '2026-10-18T00:00:00Z' };
const nintendo = { ...lego, id: 'col_2', name: 'Nintendo Switch Games' };

const createdItem = {
  id: 'item_new',
  collectionId: 'col_1',
  catalogItemId: 'cat_zelda',
  title: 'Zelda',
  conditionGrade: 'loose',
  estimatedValue: 45,
  notes: null,
  isOpenToTrade: false,
  photos: [],
  createdAt: '2026-10-18T00:00:00Z',
};

test('a scanned catalog match pre-fills the form and saves into the chosen collection', async () => {
  const calls = mockApi({
    'GET /collections/{id}': { body: lego },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
    'POST /collections/{id}/items': { status: 201, body: createdItem },
  });
  const { navigation, utils } = setup({
    collectionId: 'col_1',
    prefill: { title: 'Zelda', catalogItemId: 'cat_zelda', estimatedValue: 45, barcode: '0045496590741' },
  });
  const { findByText, getByLabelText, getByRole } = await utils;

  expect(await findByText('Found in the catalog')).toBeTruthy();
  expect(await findByText('LEGO Star Wars')).toBeTruthy(); // "Adding to …"
  expect(getByLabelText('Name').props.value).toBe('Zelda');

  // Condition is the one thing a catalog can't know — it must be chosen.
  await fireEvent.press(getByRole('button', { name: 'Add to collection' }));
  expect(await findByText('Pick a condition')).toBeTruthy();
  expect(calls.filter(c => c.method === 'POST')).toHaveLength(0);

  await fireEvent.press(getByRole('radio', { name: 'Loose' }));
  await fireEvent.press(getByRole('button', { name: 'Add to collection' }));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('ItemDetail', { itemId: 'item_new' }));
  const post = calls.find(c => c.method === 'POST');
  expect(post?.path).toBe('/collections/col_1/items');
  expect(post?.body).toEqual({
    title: 'Zelda',
    conditionGrade: 'loose',
    estimatedValue: 45,
    notes: null,
    isOpenToTrade: false,
    tags: [],
    catalogItemId: 'cat_zelda',
  });
});

test('an unknown barcode says so and leaves the form blank', async () => {
  mockApi({ 'GET /collections/{id}': { body: lego }, 'GET /collections/{id}/tag-categories': { body: { data: [] } } });
  const { utils } = setup({ collectionId: 'col_1', prefill: { barcode: '999' } });
  const { findByText, getByLabelText } = await utils;

  expect(await findByText('No catalog match')).toBeTruthy();
  expect(getByLabelText('Name').props.value).toBe('');
});

test('editing sends only a PATCH and returns to the item', async () => {
  const calls = mockApi({
    'GET /items/{id}': { body: { ...createdItem, conditionGrade: 'good' } },
    'GET /collections': { body: { data: [lego, nintendo] } },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
    'PATCH /items/{id}': { body: { ...createdItem, isOpenToTrade: true } },
  });
  const { navigation, utils } = setup({ itemId: 'item_new' });
  const { findByLabelText, getByRole } = await utils;

  await fireEvent(await findByLabelText('Open to trade'), 'valueChange', true);
  await fireEvent.press(getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  const patch = calls.find(c => c.method === 'PATCH')?.body;
  expect(patch).toMatchObject({ conditionGrade: 'good', isOpenToTrade: true });
  expect(patch).not.toHaveProperty('collectionId'); // unchanged, so not sent
});

test('an item can be moved to another collection', async () => {
  const calls = mockApi({
    'GET /items/{id}': { body: createdItem },
    'GET /collections': { body: { data: [lego, nintendo] } },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
    'PATCH /items/{id}': { body: { ...createdItem, collectionId: 'col_2' } },
  });
  const { navigation, utils } = setup({ itemId: 'item_new' });
  const { findByRole, getByRole } = await utils;

  await fireEvent.press(await findByRole('radio', { name: 'Nintendo Switch Games' }));
  await fireEvent.press(getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  // Tag categories are per collection, so a move clears tags.
  expect(calls.find(c => c.method === 'PATCH')?.body).toMatchObject({ collectionId: 'col_2', tags: [] });
});

test('tags: pick an existing value and create a new one inline', async () => {
  const categories = [
    { id: 'pkmn', collectionId: 'col_1', name: 'Pokémon', values: [{ id: 'pika', label: 'Pikachu', position: 0 }] },
    {
      id: 'rarity',
      collectionId: 'col_1',
      name: 'Rarity',
      values: [
        { id: 'common', label: 'Common', position: 0 },
        { id: 'ex', label: 'EX', position: 1 },
      ],
    },
  ];
  const calls = mockApi({
    'GET /collections/{id}': { body: lego },
    'GET /collections/{id}/tag-categories': () => ({ body: { data: categories } }),
    'POST /tag-categories/{id}/values': () => {
      const mewtwo = { id: 'mewtwo', label: 'Mewtwo', position: 1 };
      categories[0].values.push(mewtwo); // the server now has it too
      return { status: 201, body: mewtwo };
    },
    'POST /collections/{id}/items': { status: 201, body: createdItem },
  });
  const { navigation, utils } = setup({ collectionId: 'col_1' });
  const { findByRole, getByLabelText, getByRole } = await utils;

  await fireEvent.press(await findByRole('radio', { name: 'EX' }));
  await fireEvent.changeText(getByLabelText('Pokémon: search or add a value'), 'Mewtwo');
  await fireEvent.press(getByRole('button', { name: 'Add “Mewtwo” to Pokémon' }));
  expect(await findByRole('button', { name: 'Clear Pokémon' })).toBeTruthy();

  await fireEvent.changeText(getByLabelText('Name'), 'Mewtwo ex');
  await fireEvent.press(getByRole('radio', { name: 'Mint' }));
  await fireEvent.press(getByRole('button', { name: 'Add to collection' }));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalled());
  expect(calls.find(c => c.path === '/tag-categories/pkmn/values')?.body).toEqual({ label: 'Mewtwo' });
  expect(calls.find(c => c.path === '/collections/col_1/items')?.body).toMatchObject({
    tags: expect.arrayContaining([
      { categoryId: 'rarity', valueId: 'ex' },
      { categoryId: 'pkmn', valueId: 'mewtwo' },
    ]),
  });
  // Let the post-create refetch of the categories settle inside the test.
  await waitFor(() => expect(calls.filter(c => c.path === '/collections/col_1/tag-categories').length).toBeGreaterThan(1));
});
