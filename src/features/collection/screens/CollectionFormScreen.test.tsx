import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { useOutboxStore } from '@shared/offline/outbox';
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
  visibility: 'public',
  isTradeable: true,
  itemKind: 'physical',
  itemCount: 0,
  totalEstimatedValue: 0,
  coverPhotoUrl: null,
  createdAt: '2026-10-18T00:00:00Z',
};

test('creating a collection goes straight to it, then syncs with a client-generated id', async () => {
  const calls = mockApi({ 'POST /collections': req => req.json().then(body => ({ status: 201, body: { ...lego, id: (body as { id: string }).id } })) });
  const { navigation, utils } = setup(undefined);
  const { getByLabelText, getByRole } = await utils;

  await fireEvent.changeText(getByLabelText('Collection name'), '  LEGO Star Wars ');
  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  // Saved locally first: navigation doesn't wait for the server.
  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('CollectionDetail', { collectionId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) }));
  const { collectionId } = navigation.replace.mock.calls[0][1];
  await waitFor(() => expect(calls).toHaveLength(1));
  // Defaults: public, open for trading, physical — like collections always were.
  expect(calls[0].body).toEqual({ id: collectionId, name: 'LEGO Star Wars', visibility: 'public', isTradeable: true, itemKind: 'physical' });
});

test('a private, digital collection: trading is switched off and locked', async () => {
  const calls = mockApi({ 'POST /collections': req => req.json().then(body => ({ status: 201, body: { ...lego, ...(body as object) } })) });
  const { navigation, utils } = setup(undefined);
  const { getByLabelText, getByRole } = await utils;

  await fireEvent.changeText(getByLabelText('Collection name'), 'Steam Library');
  await fireEvent(getByRole('switch', { name: 'Private collection' }), 'valueChange', true);
  expect(getByRole('switch', { name: 'Open for trading' }).props.value).toBe(false);
  expect(getByRole('switch', { name: 'Open for trading' }).props.disabled).toBe(true);
  await fireEvent.press(getByRole('radio', { name: 'Digital' }));
  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalled());
  await waitFor(() => expect(calls).toHaveLength(1));
  expect(calls[0].body).toMatchObject({ name: 'Steam Library', visibility: 'private', isTradeable: false, itemKind: 'digital' });
});

test('a blank name is rejected before calling the API', async () => {
  const calls = mockApi({});
  const { utils } = setup(undefined);
  const { findByText, getByRole } = await utils;

  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  expect(await findByText('Give your collection a name')).toBeTruthy();
  expect(calls).toHaveLength(0);
});

test('if the server later refuses the create (e.g. name taken on another device), it is reported', async () => {
  mockApi({
    'POST /collections': {
      status: 409,
      body: { error: { code: 'collection_name_taken', message: 'You already have a collection called "LEGO Star Wars"' } },
    },
  });
  const { utils } = setup(undefined);
  const { getByLabelText, getByRole } = await utils;

  await fireEvent.changeText(getByLabelText('Collection name'), 'LEGO Star Wars');
  await fireEvent.press(getByRole('button', { name: 'Create collection' }));

  // A 4xx won't succeed on retry: dropped from the queue and listed for the user.
  await waitFor(() => expect(useOutboxStore.getState().rejected).toHaveLength(1));
  expect(useOutboxStore.getState().rejected[0]).toMatchObject({
    op: { description: 'Create collection “LEGO Star Wars”' },
    message: 'You already have a collection called "LEGO Star Wars"',
  });
  expect(useOutboxStore.getState().ops).toHaveLength(0);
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
  expect(calls.find(c => c.method === 'PATCH')?.body).toEqual({
    name: 'LEGO Star Wars UCS',
    visibility: 'public',
    isTradeable: true,
    itemKind: 'physical',
  });
});
