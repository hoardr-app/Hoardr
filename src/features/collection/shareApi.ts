import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import type { Collection } from './api';

export type ShareLink = components['schemas']['ShareLink'];

// Share links to public collections (Phase D6). Online-only — a link only
// means something once the server has it — unlike the collection edits in
// ./sync.ts. The owner's link rides along on the collection itself
// (Collection.shareLink), so it's patched into the cached collection.

const shareKeys = {
  resolve: (token: string) => ['share', token] as const,
};

function setShareLink(queryClient: QueryClient, collectionId: string, shareLink: ShareLink | null) {
  queryClient.setQueryData<Collection>(['collections', collectionId, 'detail'], c => (c ? { ...c, shareLink } : c));
  queryClient.setQueryData<Collection[]>(['collections'], list => list?.map(c => (c.id === collectionId ? { ...c, shareLink } : c)));
}

/** Makes (or returns the existing) link to one of your public collections. */
export function useCreateShareLink(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const { data, error } = await apiClient.POST('/collections/{collectionId}/share-link', { params: { path: { collectionId } } });
      if (error) throw error;
      return data;
    },
    onSuccess: link => setShareLink(queryClient, collectionId, link),
  });
}

/** Stops the link working. */
export function useRevokeShareLink(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const { error } = await apiClient.DELETE('/collections/{collectionId}/share-link', { params: { path: { collectionId } } });
      if (error) throw error;
    },
    onSuccess: () => setShareLink(queryClient, collectionId, null),
  });
}

/** What a share link points at (someone's public collection). */
export function useSharedCollection(token: string) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: shareKeys.resolve(token),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/share/{token}', { params: { path: { token } } });
      if (error) throw error;
      return data;
    },
  });
}
