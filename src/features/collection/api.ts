import { useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { uploadToPresignedUrl } from '@shared/api/upload';
import { i18n } from '@shared/i18n';
import { uuidv4 } from '@shared/utils/id';
import { prepareImageForUpload } from '@shared/utils/image';
import { commit, withPendingOps } from './sync';

export type Collection = components['schemas']['Collection'];
export type Item = components['schemas']['Item'];
export type ItemPhoto = components['schemas']['ItemPhoto'];
export type CreateItemRequest = components['schemas']['CreateItemRequest'];
export type UpdateItemRequest = components['schemas']['UpdateItemRequest'];
export type UpdateCollectionRequest = components['schemas']['UpdateCollectionRequest'];
export type CollectionSettings = Pick<Collection, 'visibility' | 'isTradeable' | 'itemKind'>;

/** What new collections (and the create form) start as — matches the API's defaults. */
export const DEFAULT_COLLECTION_SETTINGS: CollectionSettings = { visibility: 'public', isTradeable: true, itemKind: 'physical' };

/** Private collections can't be traded (nobody else sees the items) — enforced here and by the server. */
export function normalizeSettings(settings: CollectionSettings): CollectionSettings {
  return settings.visibility === 'private' ? { ...settings, isTradeable: false } : settings;
}
export type CatalogItem = components['schemas']['CatalogItem'];
// Query keys: everything under ['collections'] is collection-level data (the
// list, one collection, its items, its tag categories); ['items', id] is a
// single item. Writes go through ./sync.ts (saved locally first, synced later).
const keys = {
  collections: ['collections'] as const,
  collection: (collectionId: string) => ['collections', collectionId, 'detail'] as const,
  items: (collectionId: string | undefined) => ['collections', collectionId, 'items'] as const,
  item: (itemId: string) => ['items', itemId] as const,
};

const PENDING_MODERATION_POLL_MS = 4000;

/** Same error shape as the API's, so screens show it via apiErrorMessage(). */
export function localError(code: string, message: string) {
  return { error: { code, message } };
}

export function assertUniqueName(existing: string[], name: string) {
  if (existing.some(n => n.toLowerCase() === name.toLowerCase())) {
    throw localError('name_taken', i18n.t('common:errors.nameTaken', { name }));
  }
}

function invalidateItem(queryClient: QueryClient, itemId: string) {
  void queryClient.invalidateQueries({ queryKey: keys.item(itemId) });
}

// Writes run locally (no network), so they must not pause while offline.
const LOCAL_WRITE = { networkMode: 'always' } as const;

export function useCollections() {
  return useQuery({
    queryKey: keys.collections,
    queryFn: () =>
      withPendingOps(keys.collections, async () => {
        const { data, error } = await apiClient.GET('/collections');
        if (error) throw error;
        return data.data;
      }),
  });
}

export function useCollection(collectionId: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: keys.collection(collectionId),
    queryFn: () =>
      withPendingOps(keys.collection(collectionId), async () => {
        const { data, error } = await apiClient.GET('/collections/{collectionId}', {
          params: { path: { collectionId } },
        });
        if (error) throw error;
        return data;
      }),
    placeholderData: () => queryClient.getQueryData<Collection[]>(keys.collections)?.find(c => c.id === collectionId),
  });
}

export function useCreateCollection() {
  const queryClient = useQueryClient();

  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ name, ...settings }: { name: string } & CollectionSettings) => {
      assertUniqueName((queryClient.getQueryData<Collection[]>(keys.collections) ?? []).map(c => c.name), name);
      const collection: Collection = {
        id: uuidv4(),
        userId: '',
        name,
        ...normalizeSettings(settings),
        itemCount: 0,
        totalEstimatedValue: 0,
        coverPhotoUrl: null,
        createdAt: new Date().toISOString(),
      };
      await commit(queryClient, { type: 'collection.create', payload: { collection }, description: i18n.t('collections:changes.createCollection', { name }) });
      return collection;
    },
  });
}

/** Saves the name and settings. Turning trading off takes every item in the collection off trade. */
export function useUpdateCollection(collectionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ name, ...settings }: { name: string } & CollectionSettings) => {
      const others = (queryClient.getQueryData<Collection[]>(keys.collections) ?? []).filter(c => c.id !== collectionId);
      assertUniqueName(others.map(c => c.name), name);
      const patch: UpdateCollectionRequest = { name, ...normalizeSettings(settings) };
      await commit(queryClient, {
        type: 'collection.update',
        payload: { collectionId, patch },
        description: i18n.t('collections:changes.updateCollection', { name }),
      });
    },
  });
}

/** Deletes the collection and every item in it (server-side cascade). */
export function useDeleteCollection(collectionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async () => {
      const name =
        queryClient.getQueryData<Collection>(keys.collection(collectionId))?.name ?? i18n.t('collections:changes.fallbackCollectionName');
      await commit(queryClient, {
        type: 'collection.delete',
        payload: { collectionId },
        description: i18n.t('collections:changes.deleteCollection', { name }),
      });
    },
  });
}

export function useItems(collectionId: string | undefined) {
  return useQuery({
    queryKey: keys.items(collectionId),
    queryFn: () =>
      withPendingOps(
        keys.items(collectionId),
        async () => {
          const { data, error } = await apiClient.GET('/collections/{collectionId}/items', {
            params: { path: { collectionId: collectionId! } },
          });
          if (error) throw error;
          return data.data;
        },
        [],
      ),
    enabled: !!collectionId,
  });
}

/** Unknown collections count as tradeable; the server has the final say. */
function isTradeableCollection(queryClient: QueryClient, collectionId: string): boolean {
  const collection =
    queryClient.getQueryData<Collection>(keys.collection(collectionId)) ??
    queryClient.getQueryData<Collection[]>(keys.collections)?.find(c => c.id === collectionId);
  return collection?.isTradeable ?? true;
}

/** Look an item up wherever it's saved locally (its own query, or any collection's item list). */
function findItem(queryClient: QueryClient, itemId: string): Item | undefined {
  return (
    queryClient.getQueryData<Item>(keys.item(itemId)) ??
    queryClient
      .getQueriesData<Item[]>({ predicate: q => q.queryKey[0] === 'collections' && q.queryKey[2] === 'items' })
      .flatMap(([, list]) => list ?? [])
      .find(item => item.id === itemId)
  );
}

export function useItem(itemId: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: keys.item(itemId),
    queryFn: () =>
      withPendingOps(keys.item(itemId), async () => {
        const { data, error } = await apiClient.GET('/items/{itemId}', { params: { path: { itemId } } });
        if (error) throw error;
        return data;
      }),
    // Show the copy from the list immediately when navigating from it, while
    // the fresh detail loads.
    placeholderData: () => findItem(queryClient, itemId),
    // Moderation runs asynchronously server-side; poll until it settles so the
    // "pending review" badge clears on its own.
    refetchInterval: query =>
      query.state.data?.photos?.some(p => p.moderationStatus === 'pending') ? PENDING_MODERATION_POLL_MS : false,
  });
}

export function useCreateItem(collectionId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async (body: Omit<CreateItemRequest, 'id'>) => {
      const item: Item = {
        id: uuidv4(),
        collectionId: collectionId!,
        catalogItemId: body.catalogItemId ?? null,
        title: body.title,
        notes: body.notes ?? null,
        conditionGrade: body.conditionGrade ?? null,
        estimatedValue: body.estimatedValue ?? null,
        // Only tradeable collections can have items on offer (the server enforces this too).
        isOpenToTrade: (body.isOpenToTrade ?? false) && isTradeableCollection(queryClient, collectionId!),
        tags: body.tags ?? [],
        photos: [],
        createdAt: new Date().toISOString(),
      };
      await commit(queryClient, { type: 'item.create', payload: { item }, description: i18n.t('collections:changes.addItem', { title: item.title }) });
      return item;
    },
  });
}

export function useUpdateItem(itemId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async (patch: UpdateItemRequest) => {
      const before = findItem(queryClient, itemId);
      if (!before) throw localError('not_found', i18n.t('collections:errors.itemNotOnDevice'));
      const moved = patch.collectionId !== undefined && patch.collectionId !== before.collectionId;
      const targetCollectionId = patch.collectionId ?? before.collectionId;
      const after = {
        ...before,
        ...patch,
        isOpenToTrade: (patch.isOpenToTrade ?? before.isOpenToTrade) && isTradeableCollection(queryClient, targetCollectionId),
        // Tag categories are per collection, so a move clears tags (the server does the same).
        tags: patch.tags ?? (moved ? [] : before.tags),
      } as Item;
      await commit(queryClient, { type: 'item.update', payload: { before, after, patch }, description: i18n.t('collections:changes.editItem', { title: after.title }) });
      return after;
    },
  });
}

export function useDeleteItem(itemId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async () => {
      const item = findItem(queryClient, itemId);
      if (!item) return;
      await commit(queryClient, { type: 'item.delete', payload: { item }, description: i18n.t('collections:changes.deleteItem', { title: item.title }) });
    },
  });
}

export function useDeletePhoto(itemId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (photoId: string) => {
      const { error } = await apiClient.DELETE('/items/{itemId}/photos/{photoId}', {
        params: { path: { itemId, photoId } },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateItem(queryClient, itemId);
      void queryClient.invalidateQueries({ queryKey: keys.collections });
    },
  });
}

export type UploadStage = 'idle' | 'preparing' | 'uploading' | 'finishing';

/**
 * Photo pipeline: resize on-device -> get a pre-signed URL -> PUT the bytes
 * straight to object storage (with progress) -> attach the key to the item.
 */
export function useUploadItemPhoto(itemId: string) {
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<UploadStage>('idle');
  const [progress, setProgress] = useState(0);

  const mutation = useMutation({
    // Report a lost connection as an error the user can retry, rather than
    // pausing silently mid-upload.
    networkMode: 'always',
    mutationFn: async (localPath: string) => {
      setProgress(0);
      setStage('preparing');
      const fileUri = await prepareImageForUpload(localPath);

      const ticket = await apiClient.POST('/items/{itemId}/photos/upload-url', {
        params: { path: { itemId } },
        body: { contentType: 'image/jpeg' },
      });
      if (ticket.error) throw ticket.error;

      setStage('uploading');
      await uploadToPresignedUrl({
        uploadUrl: ticket.data.uploadUrl,
        fileUri,
        contentType: 'image/jpeg',
        onProgress: setProgress,
      });

      setStage('finishing');
      const attached = await apiClient.POST('/items/{itemId}/photos', {
        params: { path: { itemId } },
        body: { photoKey: ticket.data.photoKey },
      });
      if (attached.error) throw attached.error;
      return attached.data;
    },
    onSuccess: () => {
      invalidateItem(queryClient, itemId);
      void queryClient.invalidateQueries({ queryKey: keys.collections });
    },
    onSettled: () => setStage('idle'),
  });

  return { ...mutation, stage, progress };
}

export function useScanBarcode() {
  return useMutation({
    mutationFn: async (barcode: string) => {
      const { data, error, response } = await apiClient.POST('/catalog/scan', { body: { barcode } });
      // A 404 is an expected outcome ("we don't know this barcode"), not a failure.
      if (response.status === 404) return null;
      if (error) throw error;
      return data;
    },
  });
}
