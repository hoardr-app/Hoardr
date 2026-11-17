import React from 'react';
import { Alert, Share } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import type { Collection } from '../api';
import { ShareCollectionCard } from '../components/ShareCollectionCard';
import { SharedCollectionScreen } from './SharedCollectionScreen';

const navigation = { replace: jest.fn(), setOptions: jest.fn() };

const collection = (extra: Partial<Collection> = {}): Collection => ({
  id: 'col_lego',
  userId: 'u_demo',
  name: 'LEGO Star Wars',
  visibility: 'public',
  isTradeable: true,
  itemKind: 'physical',
  itemCount: 2,
  totalEstimatedValue: 100,
  coverPhotoUrl: null,
  shareLink: null,
  createdAt: '2026-10-01T00:00:00Z',
  ...extra,
});
const link = { token: 'tok123', url: 'https://hoardr.app/c/tok123', createdAt: '2026-10-29T00:00:00Z' };

let share: jest.SpyInstance;
beforeEach(() => {
  Object.values(navigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
});
afterEach(() => share.mockRestore());

test('sharing makes a link and opens the share sheet with it', async () => {
  const calls = mockApi({ 'POST /collections/{id}/share-link': { status: 201, body: link } });
  const { getByRole, getByText } = await renderWithProviders(<ShareCollectionCard collection={collection()} />);

  expect(getByText('Get a link to send to anyone — they can see this collection (not your private ones).')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Share collection' }));
  await waitFor(() =>
    expect(share).toHaveBeenCalledWith({ message: 'LEGO Star Wars — my collection on Hoardr: https://hoardr.app/c/tok123', url: 'https://hoardr.app/c/tok123' }),
  );
  expect(calls[0]).toMatchObject({ method: 'POST', path: '/collections/col_lego/share-link' });
});

test('an existing link can be shared again or stopped', async () => {
  const calls = mockApi({ 'DELETE /collections/{id}/share-link': { status: 204 } });
  const alert = jest.spyOn(Alert, 'alert');
  const { getByRole, getByText } = await renderWithProviders(<ShareCollectionCard collection={collection({ shareLink: link })} />);

  expect(getByText('Anyone with the link can see this collection in the app.')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Share link' }));
  expect(share).toHaveBeenCalledTimes(1);
  expect(calls).toHaveLength(0);

  await fireEvent.press(getByRole('button', { name: 'Stop sharing' }));
  const buttons = alert.mock.calls.at(-1)![2]!;
  await act(async () => buttons.find(b => b.text === 'Stop sharing')!.onPress!());
  await waitFor(() => expect(calls[0]).toMatchObject({ method: 'DELETE', path: '/collections/col_lego/share-link' }));
  alert.mockRestore();
});

test('private collections have nothing to share', async () => {
  const { toJSON } = await renderWithProviders(<ShareCollectionCard collection={collection({ visibility: 'private', isTradeable: false })} />);
  expect(toJSON()).toBeNull();
});

function renderShared(token = 'tok123') {
  return renderWithProviders(<SharedCollectionScreen navigation={navigation as never} route={{ key: 'k', name: 'SharedCollection', params: { token } }} />);
}

test('a share link opens the collection: read-only for someone else’s, your own screen for yours', async () => {
  mockApi({
    'GET /share/{token}': request =>
      request.url.endsWith('mine')
        ? { body: { collection: collection(), owner: { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null } } }
        : { body: { collection: collection({ id: 'col_ucs', userId: 'u_mira' }), owner: { id: 'u_mira', displayName: 'Mira K.', avatarUrl: null } } },
  });
  const first = await renderShared();
  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('PublicCollection', { collectionId: 'col_ucs' }));
  await first.unmount();

  await renderShared('mine');
  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('CollectionDetail', { collectionId: 'col_lego' }));
});

test('a link that stopped working says so', async () => {
  mockApi({ 'GET /share/{token}': { status: 404, body: { error: { code: 'not_found', message: 'Shared collection not found' } } } });
  const { findByText } = await renderShared('gone');
  expect(await findByText('This link doesn’t work any more')).toBeTruthy();
  expect(navigation.replace).not.toHaveBeenCalled();
});
