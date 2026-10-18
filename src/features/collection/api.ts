import { useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { uploadToPresignedUrl } from '@shared/api/upload';
import { prepareImageForUpload } from '@shared/utils/image';

export type Collection = components['schemas']['Collection'];
export type Item = components['schemas']['Item'];
export type ItemPhoto = components['schemas']['ItemPhoto'];
export type CreateItemRequest = components['schemas']['CreateItemRequest'];
export type UpdateItemRequest = components['schemas']['UpdateItemRequest'];
export type CatalogItem = components['schemas']['CatalogItem'];
export type CollectionStats = components['schemas']['CollectionStats'];

// Query keys: everything under ['collections'] is collection-level data (the
// list, one collection, its items, its stats); ['items', id] is a single item.
// Item mutations invalidate both, since counts/values/covers derive from items.
const keys = {
  collections: ['collections'] as const,
  collection: (collectionId: string) => ['collections', collectionId, 'detail'] as const,
  items: (collectionId: string | undefined) => ['collections', collectionId, 'items'] as const,
  stats: (collectionId: string | undefined) => ['collections', collectionId, 'stats'] as const,
  item: (itemId: string) => ['items', itemId] as const,
};

const PENDING_MODERATION_POLL_MS = 4000;

function invalidateItemQueries(queryClient: QueryClient, itemId?: string) {
  void queryClient.invalidateQueries({ queryKey: keys.collections });
  if (itemId) {
    void queryClient.invalidateQueries({ queryKey: keys.item(itemId) });
  }
}

export function useCollections() {
  return useQuery({
    queryKey: keys.collections,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections');
      if (error) throw error;
      return data.data;
    },
  });
}

export function useCollection(collectionId: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: keys.collection(collectionId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}', {
        params: { path: { collectionId } },
      });
      if (error) throw error;
      return data;
    },
    placeholderData: () => queryClient.getQueryData<Collection[]>(keys.collections)?.find(c => c.id === collectionId),
  });
}

export function useCreateCollection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await apiClient.POST('/collections', { body: { name } });
      if (error) throw error;
      return data;
    },
    onSuccess: collection => {
      queryClient.setQueryData(keys.collection(collection.id), collection);
      void queryClient.invalidateQueries({ queryKey: keys.collections, exact: true });
    },
  });
}

export function useRenameCollection(collectionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await apiClient.PATCH('/collections/{collectionId}', {
        params: { path: { collectionId } },
        body: { name },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: collection => {
      queryClient.setQueryData(keys.collection(collection.id), collection);
      void queryClient.invalidateQueries({ queryKey: keys.collections, exact: true });
    },
  });
}

/** Deletes the collection and every item in it (server-side cascade). */
export function useDeleteCollection(collectionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE('/collections/{collectionId}', { params: { path: { collectionId } } });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['collections', collectionId] });
      void queryClient.invalidateQueries({ queryKey: keys.collections, exact: true });
    },
  });
}

export function useItems(collectionId: string | undefined) {
  return useQuery({
    queryKey: keys.items(collectionId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}/items', {
        params: { path: { collectionId: collectionId! } },
      });
      if (error) throw error;
      return data.data;
    },
    enabled: !!collectionId,
  });
}

export function useCollectionStats(collectionId: string | undefined) {
  return useQuery({
    queryKey: keys.stats(collectionId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}/stats', {
        params: { path: { collectionId: collectionId! } },
      });
      if (error) throw error;
      return data;
    },
    enabled: !!collectionId,
  });
}

export function useItem(itemId: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: keys.item(itemId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/items/{itemId}', { params: { path: { itemId } } });
      if (error) throw error;
      return data;
    },
    // Show the copy from the list immediately when navigating from it, while
    // the fresh detail loads.
    placeholderData: () =>
      queryClient
        .getQueriesData<Item[]>({ predicate: q => q.queryKey[0] === 'collections' && q.queryKey[2] === 'items' })
        .flatMap(([, list]) => list ?? [])
        .find(item => item.id === itemId),
    // Moderation runs asynchronously server-side; poll until it settles so the
    // "pending review" badge clears on its own.
    refetchInterval: query =>
      query.state.data?.photos?.some(p => p.moderationStatus === 'pending') ? PENDING_MODERATION_POLL_MS : false,
  });
}

export function useCreateItem(collectionId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: CreateItemRequest) => {
      const { data, error } = await apiClient.POST('/collections/{collectionId}/items', {
        params: { path: { collectionId: collectionId! } },
        body,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: item => {
      queryClient.setQueryData(keys.item(item.id), item);
      invalidateItemQueries(queryClient);
    },
  });
}

export function useUpdateItem(itemId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: UpdateItemRequest) => {
      const { data, error } = await apiClient.PATCH('/items/{itemId}', { params: { path: { itemId } }, body });
      if (error) throw error;
      return data;
    },
    onSuccess: item => {
      queryClient.setQueryData(keys.item(item.id), item);
      invalidateItemQueries(queryClient);
    },
  });
}

export function useDeleteItem(itemId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE('/items/{itemId}', { params: { path: { itemId } } });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: keys.item(itemId) });
      invalidateItemQueries(queryClient);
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
    onSuccess: () => invalidateItemQueries(queryClient, itemId),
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
    onSuccess: () => invalidateItemQueries(queryClient, itemId),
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
