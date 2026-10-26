import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import { apiErrorMessage } from '@shared/api/errors';
import { i18n } from '@shared/i18n';
import { configureOutbox, enqueue, outboxReady, pendingOps, type OutboxOp } from '@shared/offline/outbox';
import type { Collection, Item, UpdateCollectionRequest, UpdateItemRequest } from './api';
import type { TagCategory, TagValue } from './tagsApi';

// Offline-first writes for collections, items and tags.
//
// Every write is an op. `commit()` applies it to the locally saved data (the
// persisted React Query cache) right away and queues it in the outbox, which
// sends it when online. While an op is still queued, any fresh server data
// gets the op re-applied on top (`withPendingOps`), so a refetch never
// "undoes" a change the user made offline. The same `reduce()` does both, so
// optimistic state and replayed state can't drift apart.
//
// Ids are generated on the device, so later ops can reference things created
// offline (an item in a new collection) without any id remapping.

export type CollectionOp =
  | { type: 'collection.create'; payload: { collection: Collection } }
  | { type: 'collection.update'; payload: { collectionId: string; patch: UpdateCollectionRequest } }
  // Legacy (pre-settings builds queued renames as their own op); still
  // applied/sent so a queue saved by an older build isn't lost.
  | { type: 'collection.rename'; payload: { collectionId: string; name: string } }
  | { type: 'collection.delete'; payload: { collectionId: string } }
  | { type: 'item.create'; payload: { item: Item } }
  | { type: 'item.update'; payload: { before: Item; after: Item; patch: UpdateItemRequest } }
  | { type: 'item.delete'; payload: { item: Item } }
  | { type: 'tagCategory.create'; payload: { category: TagCategory } }
  | { type: 'tagCategory.rename'; payload: { collectionId: string; categoryId: string; name: string } }
  | { type: 'tagCategory.delete'; payload: { collectionId: string; categoryId: string } }
  | { type: 'tagValue.create'; payload: { collectionId: string; categoryId: string; value: TagValue } }
  | { type: 'tagValue.rename'; payload: { collectionId: string; categoryId: string; valueId: string; label: string } }
  | { type: 'tagValue.delete'; payload: { collectionId: string; categoryId: string; valueId: string } }
  | { type: 'tagValue.reorder'; payload: { collectionId: string; categoryId: string; valueIds: string[] } };

// ---------------------------------------------------------------------------
// Which cached view a query key holds

type Target =
  | { kind: 'collections' }
  | { kind: 'collection'; collectionId: string }
  | { kind: 'items'; collectionId: string }
  | { kind: 'tagCategories'; collectionId: string }
  | { kind: 'item'; itemId: string };

function classify(key: QueryKey): Target | null {
  if (key[0] === 'collections') {
    if (key.length === 1) return { kind: 'collections' };
    const collectionId = key[1] as string;
    if (key[2] === 'detail') return { kind: 'collection', collectionId };
    if (key[2] === 'items') return { kind: 'items', collectionId };
    if (key[2] === 'tag-categories') return { kind: 'tagCategories', collectionId };
  }
  if (key[0] === 'items' && typeof key[1] === 'string') return { kind: 'item', itemId: key[1] };
  return null;
}

/** Returned by reduce() when the op deletes the thing a query holds. */
export const REMOVED = Symbol('removed');
type Data = unknown;

// ---------------------------------------------------------------------------
// Reducers

const upsert = <T extends { id: string }>(list: T[], entry: T, where: 'start' | 'end') =>
  list.some(e => e.id === entry.id) ? list.map(e => (e.id === entry.id ? entry : e)) : where === 'start' ? [entry, ...list] : [...list, entry];

function stripTags(item: Item, drop: (t: { categoryId: string; valueId: string }) => boolean): Item {
  return item.tags?.some(drop) ? { ...item, tags: item.tags.filter(t => !drop(t)) } : item;
}

/** Making a collection non-tradeable takes all its items off trade (the server does the same). */
function stopsTrading(op: CollectionOp, collectionId: string) {
  return op.type === 'collection.update' && op.payload.collectionId === collectionId && op.payload.patch.isTradeable === false;
}

const offTrade = (item: Item): Item => (item.isOpenToTrade ? { ...item, isOpenToTrade: false } : item);

/** itemCount / totalEstimatedValue change for collection `id` when `before` becomes `after` (either may be absent). */
function aggregateDelta(collectionId: string, before: Item | null, after: Item | null) {
  const inBefore = before?.collectionId === collectionId;
  const inAfter = after?.collectionId === collectionId;
  return {
    count: Number(inAfter) - Number(inBefore),
    value: (inAfter ? after?.estimatedValue ?? 0 : 0) - (inBefore ? before?.estimatedValue ?? 0 : 0),
  };
}

function withAggregates(collection: Collection, before: Item | null, after: Item | null): Collection {
  const d = aggregateDelta(collection.id, before, after);
  if (!d.count && !d.value) return collection;
  return {
    ...collection,
    itemCount: Math.max(0, collection.itemCount + d.count),
    totalEstimatedValue: Math.max(0, collection.totalEstimatedValue + d.value),
  };
}

/** Item-level before/after pair for an op, for aggregate bookkeeping. */
function itemChange(op: CollectionOp): { before: Item | null; after: Item | null } | null {
  switch (op.type) {
    case 'item.create':
      return { before: null, after: op.payload.item };
    case 'item.update':
      return { before: op.payload.before, after: op.payload.after };
    case 'item.delete':
      return { before: op.payload.item, after: null };
    default:
      return null;
  }
}

export function reduce(target: Target, data: Data, op: CollectionOp): Data | typeof REMOVED {
  if (data === REMOVED) return REMOVED;
  const change = itemChange(op);

  switch (target.kind) {
    case 'collections': {
      let list = (data as Collection[] | undefined) ?? undefined;
      if (!list) return data;
      if (op.type === 'collection.create') list = upsert(list, op.payload.collection, 'start');
      if (op.type === 'collection.rename') list = list.map(c => (c.id === op.payload.collectionId ? { ...c, name: op.payload.name } : c));
      if (op.type === 'collection.update') list = list.map(c => (c.id === op.payload.collectionId ? { ...c, ...op.payload.patch } : c));
      if (op.type === 'collection.delete') list = list.filter(c => c.id !== op.payload.collectionId);
      if (change) list = list.map(c => withAggregates(c, change.before, change.after));
      return list;
    }

    case 'collection': {
      const { collectionId } = target;
      if (op.type === 'collection.create' && op.payload.collection.id === collectionId) return data ?? op.payload.collection;
      if (!data) return data;
      const collection = data as Collection;
      if (op.type === 'collection.delete' && op.payload.collectionId === collectionId) return REMOVED;
      if (op.type === 'collection.rename' && op.payload.collectionId === collectionId) return { ...collection, name: op.payload.name };
      if (op.type === 'collection.update' && op.payload.collectionId === collectionId) return { ...collection, ...op.payload.patch };
      return change ? withAggregates(collection, change.before, change.after) : collection;
    }

    case 'items': {
      const { collectionId } = target;
      if (op.type === 'collection.create' && op.payload.collection.id === collectionId) return data ?? [];
      if (op.type === 'collection.delete' && op.payload.collectionId === collectionId) return REMOVED;
      let list = data as Item[] | undefined;
      if (!list) return data;
      if (change) {
        list = list.filter(i => i.id !== (change.before ?? change.after)!.id || change.after?.collectionId === collectionId);
        if (change.after?.collectionId === collectionId) list = upsert(list, change.after, 'start');
      }
      if (op.type === 'tagCategory.delete' && op.payload.collectionId === collectionId) {
        const { categoryId } = op.payload;
        list = list.map(i => stripTags(i, t => t.categoryId === categoryId));
      }
      if (stopsTrading(op, collectionId)) list = list.map(offTrade);
      if (op.type === 'tagValue.delete' && op.payload.collectionId === collectionId) {
        const { valueId } = op.payload;
        list = list.map(i => stripTags(i, t => t.valueId === valueId));
      }
      return list;
    }

    case 'tagCategories': {
      const { collectionId } = target;
      if (op.type === 'collection.create' && op.payload.collection.id === collectionId) return data ?? [];
      if (op.type === 'collection.delete' && op.payload.collectionId === collectionId) return REMOVED;
      const list = data as TagCategory[] | undefined;
      if (!list) return data;
      const mapCategory = (categoryId: string, fn: (c: TagCategory) => TagCategory) => list.map(c => (c.id === categoryId ? fn(c) : c));
      switch (op.type) {
        case 'tagCategory.create':
          return op.payload.category.collectionId === collectionId ? upsert(list, op.payload.category, 'end') : list;
        case 'tagCategory.rename':
          return mapCategory(op.payload.categoryId, c => ({ ...c, name: op.payload.name }));
        case 'tagCategory.delete':
          return list.filter(c => c.id !== op.payload.categoryId);
        case 'tagValue.create':
          return mapCategory(op.payload.categoryId, c =>
            c.values.some(v => v.id === op.payload.value.id) ? c : { ...c, values: [...c.values, { ...op.payload.value, position: c.values.length }] },
          );
        case 'tagValue.rename':
          return mapCategory(op.payload.categoryId, c => ({
            ...c,
            values: c.values.map(v => (v.id === op.payload.valueId ? { ...v, label: op.payload.label } : v)),
          }));
        case 'tagValue.delete':
          return mapCategory(op.payload.categoryId, c => ({
            ...c,
            values: c.values
              .filter(v => v.id !== op.payload.valueId)
              .sort((a, b) => a.position - b.position)
              .map((v, position) => ({ ...v, position })),
          }));
        case 'tagValue.reorder': {
          const order = op.payload.valueIds;
          return mapCategory(op.payload.categoryId, c => {
            const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
            const sorted = [...c.values].sort((a, b) => rank(a.id) - rank(b.id) || a.position - b.position);
            return { ...c, values: sorted.map((v, position) => ({ ...v, position })) };
          });
        }
        default:
          return list;
      }
    }

    case 'item': {
      const { itemId } = target;
      if (op.type === 'item.create' && op.payload.item.id === itemId) return data ?? op.payload.item;
      if (!data) return data;
      const item = data as Item;
      if (op.type === 'item.update' && op.payload.after.id === itemId) return { ...op.payload.after, photos: item.photos };
      if (op.type === 'item.delete' && op.payload.item.id === itemId) return REMOVED;
      if (op.type === 'collection.delete' && item.collectionId === op.payload.collectionId) return REMOVED;
      if (stopsTrading(op, item.collectionId)) return offTrade(item);
      if (op.type === 'tagCategory.delete' && item.collectionId === op.payload.collectionId) {
        return stripTags(item, t => t.categoryId === op.payload.categoryId);
      }
      if (op.type === 'tagValue.delete' && item.collectionId === op.payload.collectionId) {
        return stripTags(item, t => t.valueId === op.payload.valueId);
      }
      return item;
    }
  }
}

// ---------------------------------------------------------------------------
// Applying ops to the local data

/** Keys that don't exist yet but should, once `op` is applied (e.g. a new collection's empty item list). */
function seedKeys(op: CollectionOp): QueryKey[] {
  if (op.type === 'collection.create') {
    const id = op.payload.collection.id;
    return [
      ['collections', id, 'detail'],
      ['collections', id, 'items'],
      ['collections', id, 'tag-categories'],
    ];
  }
  if (op.type === 'item.create') return [['items', op.payload.item.id]];
  return [];
}

export function applyOpToCache(queryClient: QueryClient, op: CollectionOp) {
  const keys = new Map<string, QueryKey>();
  for (const query of queryClient.getQueryCache().getAll()) keys.set(query.queryHash, query.queryKey);
  for (const key of seedKeys(op)) keys.set(JSON.stringify(key), key);

  for (const key of keys.values()) {
    const target = classify(key);
    if (!target) continue;
    const before = queryClient.getQueryData(key);
    const after = reduce(target, before, op);
    if (after === REMOVED) queryClient.removeQueries({ queryKey: key, exact: true });
    else if (after !== before && after !== undefined) queryClient.setQueryData(key, after);
  }
}

// A function so the message is looked up when thrown, not at import time.
const notFound = () => ({ error: { code: 'not_found', message: i18n.t('common:errors.noLongerExists') } });

function isNotFound(error: unknown) {
  return (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';
}

/**
 * queryFn wrapper for anything ops can touch: fetches, then re-applies ops
 * the server hasn't confirmed yet. A 404 for something created offline (not
 * synced yet) is expected — rebuild it from the ops instead.
 */
export async function withPendingOps<T>(key: QueryKey, fetcher: () => Promise<T>, emptyValue?: T): Promise<T> {
  await outboxReady();
  const target = classify(key);
  let data: Data;
  try {
    data = await fetcher();
  } catch (error) {
    if (!isNotFound(error) || pendingOps().length === 0) throw error;
    data = emptyValue;
  }
  if (target) {
    for (const op of pendingOps() as unknown as CollectionOp[]) {
      data = reduce(target, data, op);
      if (data === REMOVED) throw notFound();
    }
  }
  if (data === undefined) throw notFound();
  return data as T;
}

/** Apply locally now, sync later. Resolves once the change is saved on the device. */
export async function commit(queryClient: QueryClient, op: CollectionOp & { description: string }) {
  await outboxReady();
  applyOpToCache(queryClient, op);
  await enqueue<CollectionOp['payload']>(op);
}

/** True while `id` was created on this device and hasn't reached the server yet. */
export function isUnsynced(id: string) {
  return (pendingOps() as unknown as CollectionOp[]).some(
    op =>
      (op.type === 'item.create' && op.payload.item.id === id) ||
      (op.type === 'collection.create' && op.payload.collection.id === id),
  );
}

// ---------------------------------------------------------------------------
// Sending ops to the server

export class SyncError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super(apiErrorMessage(body, i18n.t('collections:errors.serverReturned', { status })));
  }
}

async function send(request: Promise<{ error?: unknown; response: Response }>, { notFoundIsDone = false } = {}) {
  const { error, response } = await request;
  if (!error && response.ok) return;
  // Deleting something that's already gone is the outcome we wanted.
  if (notFoundIsDone && response.status === 404) return;
  throw new SyncError(response.status, error);
}

async function execute(raw: OutboxOp) {
  const op = raw as unknown as CollectionOp;
  switch (op.type) {
    case 'collection.create': {
      const { id, name, visibility, isTradeable, itemKind } = op.payload.collection;
      // Settings may be missing on ops queued by a pre-settings build; the API then uses its defaults.
      return send(apiClient.POST('/collections', { body: { id, name, visibility, isTradeable, itemKind } }));
    }
    case 'collection.update':
      return send(
        apiClient.PATCH('/collections/{collectionId}', { params: { path: { collectionId: op.payload.collectionId } }, body: op.payload.patch }),
      );
    case 'collection.rename':
      return send(apiClient.PATCH('/collections/{collectionId}', { params: { path: { collectionId: op.payload.collectionId } }, body: { name: op.payload.name } }));
    case 'collection.delete':
      return send(apiClient.DELETE('/collections/{collectionId}', { params: { path: { collectionId: op.payload.collectionId } } }), { notFoundIsDone: true });
    case 'item.create': {
      const { id, collectionId, title, notes, conditionGrade, estimatedValue, isOpenToTrade, catalogItemId, tags } = op.payload.item;
      return send(
        apiClient.POST('/collections/{collectionId}/items', {
          params: { path: { collectionId } },
          body: { id, title, notes, conditionGrade, estimatedValue, isOpenToTrade, catalogItemId, tags },
        }),
      );
    }
    case 'item.update':
      return send(apiClient.PATCH('/items/{itemId}', { params: { path: { itemId: op.payload.after.id } }, body: op.payload.patch }));
    case 'item.delete':
      return send(apiClient.DELETE('/items/{itemId}', { params: { path: { itemId: op.payload.item.id } } }), { notFoundIsDone: true });
    case 'tagCategory.create': {
      const { id, collectionId, name } = op.payload.category;
      return send(apiClient.POST('/collections/{collectionId}/tag-categories', { params: { path: { collectionId } }, body: { id, name } }));
    }
    case 'tagCategory.rename':
      return send(apiClient.PATCH('/tag-categories/{categoryId}', { params: { path: { categoryId: op.payload.categoryId } }, body: { name: op.payload.name } }));
    case 'tagCategory.delete':
      return send(apiClient.DELETE('/tag-categories/{categoryId}', { params: { path: { categoryId: op.payload.categoryId } } }), { notFoundIsDone: true });
    case 'tagValue.create': {
      const { id, label } = op.payload.value;
      return send(apiClient.POST('/tag-categories/{categoryId}/values', { params: { path: { categoryId: op.payload.categoryId } }, body: { id, label } }));
    }
    case 'tagValue.rename': {
      const { categoryId, valueId, label } = op.payload;
      return send(apiClient.PATCH('/tag-categories/{categoryId}/values/{valueId}', { params: { path: { categoryId, valueId } }, body: { label } }));
    }
    case 'tagValue.delete': {
      const { categoryId, valueId } = op.payload;
      return send(apiClient.DELETE('/tag-categories/{categoryId}/values/{valueId}', { params: { path: { categoryId, valueId } } }), { notFoundIsDone: true });
    }
    case 'tagValue.reorder': {
      const { categoryId, valueIds } = op.payload;
      return send(apiClient.PUT('/tag-categories/{categoryId}/values/order', { params: { path: { categoryId } }, body: { valueIds } }));
    }
  }
}

/** 4xx (except auth/timeouts/rate limits) won't succeed on retry — report it. Network errors and 5xx: retry. */
function permanentFailure(error: unknown): string | null {
  if (!(error instanceof SyncError)) return null;
  const { status } = error;
  if (status >= 400 && status < 500 && ![401, 408, 429].includes(status)) return error.message;
  return null;
}

let configuredClient: QueryClient | null = null;

/** Hook the outbox up to the API and to `queryClient` (refetched once everything has synced). */
export function configureCollectionSync(queryClient: QueryClient) {
  configuredClient = queryClient;
  configureOutbox({
    execute,
    permanentFailure,
    onDrained: () => {
      // Pick up what only the server knows (cover photos, moderation, and the
      // true state behind any refused change).
      void configuredClient?.invalidateQueries({ queryKey: ['collections'] });
      void configuredClient?.invalidateQueries({ queryKey: ['items'] });
      // Items opened to / taken off trade (or edited) change your trade list and matches.
      void configuredClient?.invalidateQueries({ queryKey: ['tradeable'] });
      void configuredClient?.invalidateQueries({ queryKey: ['matches'] });
    },
  });
}
