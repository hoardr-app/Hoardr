import { QueryClient, onlineManager } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { flushOutbox, resetOutboxForTests, startOutbox, useOutboxStore } from '@shared/offline/outbox';
import type { Collection, Item } from './api';
import { commit, configureCollectionSync, withPendingOps } from './sync';
import type { TagCategory } from './tagsApi';

const COLLECTIONS = ['collections'];
const ID = { col: 'c0000000-0000-4000-8000-000000000001', item: 'i0000000-0000-4000-8000-000000000001' };

const lego: Collection = {
  id: 'col_lego',
  userId: 'u1',
  name: 'LEGO',
  visibility: 'public',
  isTradeable: true,
  itemKind: 'physical',
  itemCount: 1,
  totalEstimatedValue: 85,
  coverPhotoUrl: null,
  createdAt: '2026-01-01T00:00:00Z',
};

function newItem(over: Partial<Item> = {}): Item {
  return {
    id: ID.item,
    collectionId: ID.col,
    title: 'Charizard',
    conditionGrade: 'mint',
    estimatedValue: 300,
    isOpenToTrade: false,
    tags: [],
    photos: [],
    createdAt: '2026-10-18T00:00:00Z',
    ...over,
  };
}

let qc: QueryClient;

// As App.tsx does at startup: sync when the connection comes back.
beforeAll(() => startOutbox());

beforeEach(() => {
  resetOutboxForTests();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  configureCollectionSync(qc);
  qc.setQueryData(COLLECTIONS, [lego]);
  onlineManager.setOnline(false);
});

afterEach(() => {
  onlineManager.setOnline(true);
  resetOutboxForTests();
});

const newCollection: Collection = { ...lego, id: ID.col, name: 'Pokémon', itemCount: 0, totalEstimatedValue: 0 };
const rarity: TagCategory = { id: 'tc-rarity', collectionId: ID.col, name: 'Rarity', values: [] };

async function offlineSession() {
  await commit(qc, { type: 'collection.create', payload: { collection: newCollection }, description: 'Create “Pokémon”' });
  await commit(qc, { type: 'tagCategory.create', payload: { category: rarity }, description: 'Add Rarity' });
  await commit(qc, {
    type: 'tagValue.create',
    payload: { collectionId: ID.col, categoryId: rarity.id, value: { id: 'tv-holo', label: 'Holo', position: 0 } },
    description: 'Add Holo',
  });
  await commit(qc, {
    type: 'item.create',
    payload: { item: newItem({ tags: [{ categoryId: rarity.id, valueId: 'tv-holo' }] }) },
    description: 'Add Charizard',
  });
}

test('offline: a new collection, its tags and an item are usable locally before anything is sent', async () => {
  const calls = mockApi({});

  await offlineSession();

  expect(calls).toHaveLength(0);
  expect(useOutboxStore.getState().ops.map(o => o.type)).toEqual(['collection.create', 'tagCategory.create', 'tagValue.create', 'item.create']);
  expect(useOutboxStore.getState().status).toBe('offline');

  // Every view the screens read is populated locally.
  const list = qc.getQueryData<Collection[]>(COLLECTIONS)!;
  expect(list.map(c => c.name)).toEqual(['Pokémon', 'LEGO']);
  expect(list[0]).toMatchObject({ itemCount: 1, totalEstimatedValue: 300 });
  expect(qc.getQueryData<Item[]>(['collections', ID.col, 'items'])!.map(i => i.title)).toEqual(['Charizard']);
  expect(qc.getQueryData<TagCategory[]>(['collections', ID.col, 'tag-categories'])![0].values.map(v => v.label)).toEqual(['Holo']);
  expect(qc.getQueryData<Item>(['items', ID.item])?.title).toBe('Charizard');
});

test('back online: ops are sent in order, with the same client ids, then data is refetched', async () => {
  const calls = mockApi({
    'POST /collections': { status: 201, body: newCollection },
    'POST /collections/{id}/tag-categories': { status: 201, body: rarity },
    'POST /tag-categories/{id}/values': { status: 201, body: { id: 'tv-holo', label: 'Holo', position: 0 } },
    'POST /collections/{id}/items': { status: 201, body: newItem() },
    'GET /collections': { body: { data: [newCollection, lego] } },
    'GET /collections/{id}/items': { body: { data: [newItem()] } },
    'GET /collections/{id}/tag-categories': { body: { data: [rarity] } },
    'GET /items/{id}': { body: newItem() },
  });
  await offlineSession();

  onlineManager.setOnline(true);

  await waitFor(() => expect(useOutboxStore.getState().ops).toHaveLength(0));
  const writes = calls.filter(c => c.method !== 'GET');
  expect(writes.map(c => `${c.method} ${c.path}`)).toEqual([
    'POST /collections',
    `POST /collections/${ID.col}/tag-categories`,
    'POST /tag-categories/tc-rarity/values',
    `POST /collections/${ID.col}/items`,
  ]);
  expect(writes[0].body).toEqual({ id: ID.col, name: 'Pokémon', visibility: 'public', isTradeable: true, itemKind: 'physical' });
  expect(writes[3].body).toMatchObject({ id: ID.item, tags: [{ categoryId: 'tc-rarity', valueId: 'tv-holo' }] });
  expect(useOutboxStore.getState().status).toBe('idle');
});

test('a server refresh while changes are queued keeps the local changes on top', async () => {
  mockApi({ 'GET /collections': { body: { data: [lego] } } }); // server hasn't seen the new collection yet
  await commit(qc, { type: 'collection.create', payload: { collection: newCollection }, description: 'Create' });
  await commit(qc, { type: 'collection.rename', payload: { collectionId: 'col_lego', name: 'LEGO Star Wars' }, description: 'Rename' });

  onlineManager.setOnline(true); // (requests for the ops themselves will fail in this test — that's fine)
  const fresh = await withPendingOps(COLLECTIONS, async () => [lego]);

  expect(fresh.map(c => c.name)).toEqual(['Pokémon', 'LEGO Star Wars']);
});

test('something created offline but not yet synced is rebuilt locally instead of 404ing', async () => {
  await commit(qc, { type: 'collection.create', payload: { collection: newCollection }, description: 'Create' });
  await commit(qc, { type: 'item.create', payload: { item: newItem() }, description: 'Add' });

  const notFound = () => Promise.reject({ error: { code: 'not_found', message: 'Item not found' } });
  await expect(withPendingOps(['items', ID.item], notFound)).resolves.toMatchObject({ title: 'Charizard' });
  await expect(withPendingOps(['collections', ID.col, 'items'], notFound, [])).resolves.toHaveLength(1);
});

test('deleting a collection offline removes it and its items everywhere locally', async () => {
  await offlineSession();
  await commit(qc, { type: 'collection.delete', payload: { collectionId: ID.col }, description: 'Delete' });

  expect(qc.getQueryData<Collection[]>(COLLECTIONS)!.map(c => c.name)).toEqual(['LEGO']);
  expect(qc.getQueryData(['collections', ID.col, 'items'])).toBeUndefined();
  expect(qc.getQueryData(['items', ID.item])).toBeUndefined();
  // The queued creates still go first, so the server ends in the same state.
  expect(useOutboxStore.getState().ops.at(-1)?.type).toBe('collection.delete');
});

test('moving an item updates both collections and clears its tags', async () => {
  await offlineSession();
  const before = qc.getQueryData<Item>(['items', ID.item])!;
  const after = { ...before, collectionId: 'col_lego', tags: [] };
  qc.setQueryData(['collections', 'col_lego', 'items'], []);

  await commit(qc, { type: 'item.update', payload: { before, after, patch: { collectionId: 'col_lego' } }, description: 'Move' });

  expect(qc.getQueryData<Item[]>(['collections', ID.col, 'items'])).toEqual([]);
  expect(qc.getQueryData<Item[]>(['collections', 'col_lego', 'items'])![0]).toMatchObject({ id: ID.item, tags: [] });
  const counts = Object.fromEntries(qc.getQueryData<Collection[]>(COLLECTIONS)!.map(c => [c.name, c.itemCount]));
  expect(counts).toEqual({ Pokémon: 0, LEGO: 2 });
});

test('turning trading off takes the collection’s items off trade locally, like the server does', async () => {
  await offlineSession();
  const before = qc.getQueryData<Item>(['items', ID.item])!;
  await commit(qc, {
    type: 'item.update',
    payload: { before, after: { ...before, isOpenToTrade: true }, patch: { isOpenToTrade: true } },
    description: 'Offer',
  });

  await commit(qc, {
    type: 'collection.update',
    payload: { collectionId: ID.col, patch: { name: 'Pokémon', visibility: 'private', isTradeable: false, itemKind: 'digital' } },
    description: 'Make private',
  });

  expect(qc.getQueryData<Collection[]>(COLLECTIONS)![0]).toMatchObject({ visibility: 'private', isTradeable: false, itemKind: 'digital' });
  expect(qc.getQueryData<Item>(['items', ID.item])?.isOpenToTrade).toBe(false);
  expect(qc.getQueryData<Item[]>(['collections', ID.col, 'items'])![0].isOpenToTrade).toBe(false);
});

test('a network failure keeps the op queued and retries; a 4xx is reported and dropped', async () => {
  let attempts = 0;
  mockApi({
    'PATCH /collections/{id}': () => {
      attempts++;
      if (attempts === 1) throw new TypeError('Network request failed');
      return { status: 404, body: { error: { code: 'not_found', message: 'Collection not found' } } };
    },
  });
  await commit(qc, { type: 'collection.rename', payload: { collectionId: 'col_gone', name: 'X' }, description: 'Rename to X' });

  onlineManager.setOnline(true);
  await waitFor(() => expect(useOutboxStore.getState().status).toBe('retrying'));
  expect(useOutboxStore.getState().ops[0].attempts).toBe(1);

  await flushOutbox(); // what the backoff timer / reconnect would do
  expect(useOutboxStore.getState().ops).toHaveLength(0);
  expect(useOutboxStore.getState().rejected[0]).toMatchObject({ op: { description: 'Rename to X' }, message: 'Collection not found' });
});
