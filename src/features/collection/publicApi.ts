import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import type { Collection, Item } from './api';
import type { TagCategory } from './tagsApi';

// Read-only access to OTHER users' public collections (from their profile, or
// an item linked in a post). Deliberately separate from ./api.ts: those hooks
// are the user's own local-first data (sync.ts replays queued edits onto
// everything under ['collections'] / ['items']), and it's all saved on the
// device indefinitely. Someone else's collection is neither — it lives under
// ['public', ...], online-only, and isn't persisted.
export const publicKeys = {
  all: ['public'] as const,
  collection: (collectionId: string) => ['public', 'collections', collectionId] as const,
  items: (collectionId: string) => ['public', 'collections', collectionId, 'items'] as const,
  tagCategories: (collectionId: string) => ['public', 'collections', collectionId, 'tag-categories'] as const,
  item: (itemId: string) => ['public', 'items', itemId] as const,
};

export function usePublicCollection(collectionId: string | undefined) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: publicKeys.collection(collectionId ?? ''),
    queryFn: async (): Promise<Collection> => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}', { params: { path: { collectionId: collectionId! } } });
      if (error) throw error;
      return data;
    },
    enabled: !!collectionId,
  });
}

export function usePublicItems(collectionId: string) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: publicKeys.items(collectionId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}/items', { params: { path: { collectionId } } });
      if (error) throw error;
      return data.data;
    },
  });
}

export function usePublicTagCategories(collectionId: string | undefined) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: publicKeys.tagCategories(collectionId ?? ''),
    queryFn: async (): Promise<TagCategory[]> => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}/tag-categories', {
        params: { path: { collectionId: collectionId! } },
      });
      if (error) throw error;
      return data.data;
    },
    enabled: !!collectionId,
  });
}

export function usePublicItem(itemId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: publicKeys.item(itemId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/items/{itemId}', { params: { path: { itemId } } });
      if (error) throw error;
      return data;
    },
    // The copy from the collection's list, while the detail loads.
    placeholderData: () =>
      queryClient
        .getQueriesData<Item[]>({ queryKey: ['public', 'collections'] })
        .flatMap(([key, data]) => (key[3] === 'items' && data ? data : []))
        .find(item => item.id === itemId),
  });
}
