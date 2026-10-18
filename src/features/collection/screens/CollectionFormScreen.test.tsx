import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { CollectionFormScreen } from './CollectionFormScreen';

type Props = React.ComponentProps<typeof CollectionFormScreen>;

function setup(params: Props['route']['params']) {
  const navigation = { setOptions: jest.fn(), replace: jest.fn(), goBack: jest.fn(), popTo: jest.fn() };
  const route = { key: 'CollectionForm-1', name: 'CollectionForm', params } as Props['route'];
  const utils = renderWithProviders(<CollectionFormScreen navigation={navigation as unknown as Props['navigation']} route={route} />);
  return { navigation, utils };
}

const lego = {
  id: 'col_1',
  userId: 'u1',
  name: 'LEGO Star Wars',
  itemCount: 0,
  totalEstimatedValue: 0,
  coverPhotoUrl: null,
  createdAt: '2026-10-18T00:00:00Z',
};

test('creating a collection goes straight to it, ready for items', async () => {
  const calls = mockApi({ 'POST /collections': { status: 201, body: lego } });
  const { navigation, utils } = setup(undefined);
  const { getByLabelText, getByRole } = await utils;

  await fireEvent.changeText(getByLabelText('Collection name'), '  LEGO Star Wars ');
  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('CollectionDetail', { collectionId: 'col_1' }));
  expect(calls[0].body).toEqual({ name: 'LEGO Star Wars' });
});

test('a blank name is rejected before calling the API', async () => {
  const calls = mockApi({});
  const { utils } = setup(undefined);
  const { findByText, getByRole } = await utils;

  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  expect(await findByText('Give your collection a name')).toBeTruthy();
  expect(calls).toHaveLength(0);
});

test('a duplicate name shows the server message', async () => {
  mockApi({
    'POST /collections': {
      status: 409,
      body: { error: { code: 'collection_name_taken', message: 'You already have a collection called "LEGO Star Wars"' } },
    },
  });
  const { utils } = setup(undefined);
  const { findByText, getByLabelText, getByRole } = await utils;

  await fireEvent.changeText(getByLabelText('Collection name'), 'LEGO Star Wars');
  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  expect(await findByText('You already have a collection called "LEGO Star Wars"')).toBeTruthy();
});

test('renaming saves and returns', async () => {
  const calls = mockApi({
    'GET /collections/{id}': { body: lego },
    'PATCH /collections/{id}': { body: { ...lego, name: 'LEGO Star Wars UCS' } },
  });
  const { navigation, utils } = setup({ collectionId: 'col_1' });
  const { findByLabelText, getByRole } = await utils;

  await fireEvent.changeText(await findByLabelText('Collection name'), 'LEGO Star Wars UCS');
  await fireEvent.press(getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  expect(calls.find(c => c.method === 'PATCH')?.body).toEqual({ name: 'LEGO Star Wars UCS' });
});
