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

const lego = { id: 'col_1', userId: 'u1', name: 'LEGO Star Wars', visibility: 'public', isTradeable: true, itemKind: 'physical', itemCount: 0, totalEstimatedValue: 0, coverPhotoUrl: null, createdAt: '2026-10-18T00:00:00Z' };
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

  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('ItemDetail', { itemId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) }));
  const { itemId } = navigation.replace.mock.calls[0][1];
  await waitFor(() => expect(calls.find(c => c.method === 'POST')).toBeDefined());
  const post = calls.find(c => c.method === 'POST');
  expect(post?.path).toBe('/collections/col_1/items');
  expect(post?.body).toEqual({
    id: itemId,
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
    'POST /tag-categories/{id}/values': async req => {
      const { id, label } = (await req.json()) as { id: string; label: string };
      const value = { id, label, position: categories[0].values.length };
      categories[0].values.push(value); // the server now has it too
      return { status: 201, body: value };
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
  await waitFor(() => expect(calls.find(c => c.path === '/collections/col_1/items')).toBeDefined());
  // The new value is created with a client id, and the item references that
  // same id — in order, so the server already knows it when the item arrives.
  const valueCall = calls.find(c => c.path === '/tag-categories/pkmn/values')!;
  expect(valueCall.body).toEqual({ id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/), label: 'Mewtwo' });
  const mewtwoId = (valueCall.body as { id: string }).id;
  expect(calls.indexOf(valueCall)).toBeLessThan(calls.findIndex(c => c.path === '/collections/col_1/items'));
  expect(calls.find(c => c.path === '/collections/col_1/items')?.body).toMatchObject({
    tags: expect.arrayContaining([
      { categoryId: 'rarity', valueId: 'ex' },
      { categoryId: 'pkmn', valueId: mewtwoId },
    ]),
  });
  // Let the post-create refetch of the categories settle inside the test.
  await waitFor(() => expect(calls.filter(c => c.path === '/collections/col_1/tag-categories').length).toBeGreaterThan(1));
});

test('digital, non-tradeable collection: condition is optional and trading isn’t offered', async () => {
  const steam = { ...lego, id: 'col_steam', name: 'Steam Library', visibility: 'private', isTradeable: false, itemKind: 'digital' };
  const calls = mockApi({
    'GET /collections/{id}': { body: steam },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
    'POST /collections/{id}/items': { status: 201, body: { ...createdItem, collectionId: 'col_steam', conditionGrade: null } },
  });
  const { navigation, utils } = setup({ collectionId: 'col_steam' });
  const { findByText, getByLabelText, getByRole, getByText, queryByRole } = await utils;

  expect(await findByText('Condition (optional)')).toBeTruthy();
  expect(queryByRole('switch', { name: 'Open to trade' })).toBeNull();
  expect(getByText('This collection isn’t open for trading, so its items can’t be offered.')).toBeTruthy();

  await fireEvent.changeText(getByLabelText('Name'), 'Hollow Knight');
  await fireEvent.press(getByRole('button', { name: 'Add to collection' }));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalled());
  await waitFor(() => expect(calls.find(c => c.method === 'POST')).toBeDefined());
  expect(calls.find(c => c.method === 'POST')?.body).toMatchObject({ title: 'Hollow Knight', conditionGrade: null, isOpenToTrade: false });
});

test('an item locked in an accepted trade can be edited, but not moved or taken off trade', async () => {
  mockApi({
    'GET /items/{id}': { body: { ...createdItem, isOpenToTrade: true, activeTradeId: 't9' } },
    'GET /collections': { body: { data: [lego, nintendo] } },
    'GET /collections/{id}/tag-categories': { body: { data: [] } },
  });
  const { utils } = setup({ itemId: 'item_new' });
  const { findByLabelText, getByText, queryByRole } = await utils;

  expect((await findByLabelText('Open to trade')).props.disabled).toBe(true);
  expect(getByText('This item is part of an accepted trade, so it stays on offer and in this collection until the trade is finished or cancelled.')).toBeTruthy();
  expect(queryByRole('radiogroup', { name: 'Collection' })).toBeNull();
});
