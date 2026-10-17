import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';

export type Item = components['schemas']['Item'];
export type CreateItemRequest = components['schemas']['CreateItemRequest'];

export function useCollections() {
  return useQuery({
    queryKey: ['collections'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections');
      if (error) throw error;
      return data.data;
    },
  });
}

export function useItems(collectionId: string | undefined) {
  return useQuery({
    queryKey: ['collections', collectionId, 'items'],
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
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['collections', collectionId, 'items'] });
    },
  });
}
