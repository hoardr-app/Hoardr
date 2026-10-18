import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { TagCategoriesScreen } from './TagCategoriesScreen';

type Props = React.ComponentProps<typeof TagCategoriesScreen>;

function setup() {
  const route = { key: 'TagCategories-1', name: 'TagCategories', params: { collectionId: 'col_1' } } as Props['route'];
  return renderWithProviders(<TagCategoriesScreen navigation={{} as Props['navigation']} route={route} />);
}

const rarity = () => ({
  id: 'rarity',
  collectionId: 'col_1',
  name: 'Rarity',
  values: [
    { id: 'common', label: 'Common', position: 0 },
    { id: 'rare', label: 'Rare', position: 1 },
    { id: 'ex', label: 'EX', position: 2 },
  ],
});

test('reordering a value sends the full new order', async () => {
  let server = rarity();
  const calls = mockApi({
    'GET /collections/{id}/tag-categories': () => ({ body: { data: [server] } }),
    'PUT /tag-categories/{id}/values/order': async req => {
      const { valueIds } = (await req.json()) as { valueIds: string[] };
      server = { ...server, values: valueIds.map((id, position) => ({ ...server.values.find(v => v.id === id)!, position })) };
      return { body: server };
    },
  });
  const { findByLabelText } = await setup();

  // Same code path as a drag-and-drop, via the screen-reader action.
  await fireEvent(await findByLabelText('EX, position 3 of 3'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });

  await waitFor(() => expect(calls.find(c => c.method === 'PUT')).toBeDefined());
  expect(calls.find(c => c.method === 'PUT')).toMatchObject({
    path: '/tag-categories/rarity/values/order',
    body: { valueIds: ['common', 'ex', 'rare'] },
  });
  // Optimistic: the new order shows before the server answers.
  expect(await findByLabelText('EX, position 2 of 3')).toBeTruthy();
});

test('adds a category and a value', async () => {
  const categories: ReturnType<typeof rarity>[] = [];
  const calls = mockApi({
    'GET /collections/{id}/tag-categories': () => ({ body: { data: categories } }),
    'POST /collections/{id}/tag-categories': async req => {
      const { id, name } = (await req.json()) as { id: string; name: string };
      categories.push({ ...rarity(), id, name, values: [] });
      return { status: 201, body: categories[0] };
    },
    'POST /tag-categories/{id}/values': async req => {
      const { id, label } = (await req.json()) as { id: string; label: string };
      const value = { id, label, position: 0 };
      categories[0].values.push(value);
      return { status: 201, body: value };
    },
  });
  const { findByText, findByLabelText, getByLabelText, getAllByRole } = await setup();

  expect(await findByText('No categories yet')).toBeTruthy();
  await fireEvent.changeText(getByLabelText('New category'), 'Rarity');
  await fireEvent.press(getAllByRole('button', { name: 'Add' })[0]);

  await fireEvent.changeText(await findByLabelText('Add a Rarity value'), 'Holo Rare');
  await fireEvent.press(getAllByRole('button', { name: 'Add' })[1]);

  expect(await findByLabelText('Holo Rare, position 1 of 1')).toBeTruthy();
  await waitFor(() => expect(calls.filter(c => c.method === 'POST')).toHaveLength(2));
  expect(calls.filter(c => c.method === 'POST').map(c => c.body)).toEqual([
    { id: expect.any(String), name: 'Rarity' },
    { id: expect.any(String), label: 'Holo Rare' },
  ]);
});
