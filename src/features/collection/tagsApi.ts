import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';

export type TagCategory = components['schemas']['TagCategory'];
export type TagValue = components['schemas']['TagValue'];
export type ItemTag = components['schemas']['ItemTag'];

// Lives under ['collections', id] so it's dropped along with its collection.
const tagCategoriesKey = (collectionId: string) => ['collections', collectionId, 'tag-categories'] as const;
const itemsKey = (collectionId: string) => ['collections', collectionId, 'items'] as const;

function invalidateCategories(queryClient: QueryClient, collectionId: string, { itemsToo = false } = {}) {
  void queryClient.invalidateQueries({ queryKey: tagCategoriesKey(collectionId) });
  if (itemsToo) {
    // Deleting a category/value strips it from items server-side.
    void queryClient.invalidateQueries({ queryKey: itemsKey(collectionId) });
    void queryClient.invalidateQueries({ queryKey: ['items'] });
  }
}

export function useTagCategories(collectionId: string | undefined) {
  return useQuery({
    queryKey: tagCategoriesKey(collectionId ?? ''),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/collections/{collectionId}/tag-categories', {
        params: { path: { collectionId: collectionId! } },
      });
      if (error) throw error;
      return data.data;
    },
    enabled: !!collectionId,
  });
}

export function useCreateTagCategory(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await apiClient.POST('/collections/{collectionId}/tag-categories', {
        params: { path: { collectionId } },
        body: { name },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateCategories(queryClient, collectionId),
  });
}

export function useRenameTagCategory(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, name }: { categoryId: string; name: string }) => {
      const { data, error } = await apiClient.PATCH('/tag-categories/{categoryId}', {
        params: { path: { categoryId } },
        body: { name },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateCategories(queryClient, collectionId),
  });
}

export function useDeleteTagCategory(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (categoryId: string) => {
      const { error } = await apiClient.DELETE('/tag-categories/{categoryId}', { params: { path: { categoryId } } });
      if (error) throw error;
    },
    onSuccess: () => invalidateCategories(queryClient, collectionId, { itemsToo: true }),
  });
}

export function useCreateTagValue(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, label }: { categoryId: string; label: string }) => {
      const { data, error } = await apiClient.POST('/tag-categories/{categoryId}/values', {
        params: { path: { categoryId } },
        body: { label },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (value, { categoryId }) => {
      // Add it to the cache now: the item form selects the new value
      // immediately and looks it up here — waiting for the refetch would flicker.
      queryClient.setQueryData<TagCategory[]>(tagCategoriesKey(collectionId), categories =>
        categories?.map(c => (c.id === categoryId ? { ...c, values: [...c.values, value] } : c)),
      );
      invalidateCategories(queryClient, collectionId);
    },
  });
}

export function useRenameTagValue(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, valueId, label }: { categoryId: string; valueId: string; label: string }) => {
      const { data, error } = await apiClient.PATCH('/tag-categories/{categoryId}/values/{valueId}', {
        params: { path: { categoryId, valueId } },
        body: { label },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateCategories(queryClient, collectionId),
  });
}

export function useDeleteTagValue(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, valueId }: { categoryId: string; valueId: string }) => {
      const { error } = await apiClient.DELETE('/tag-categories/{categoryId}/values/{valueId}', {
        params: { path: { categoryId, valueId } },
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateCategories(queryClient, collectionId, { itemsToo: true }),
  });
}

/** Applies the new order to the cache immediately (so a drag doesn't snap back), rolling back on failure. */
export function useReorderTagValues(collectionId: string) {
  const queryClient = useQueryClient();
  const key = tagCategoriesKey(collectionId);

  return useMutation({
    mutationFn: async ({ categoryId, valueIds }: { categoryId: string; valueIds: string[] }) => {
      const { data, error } = await apiClient.PUT('/tag-categories/{categoryId}/values/order', {
        params: { path: { categoryId } },
        body: { valueIds },
      });
      if (error) throw error;
      return data;
    },
    onMutate: async ({ categoryId, valueIds }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TagCategory[]>(key);
      queryClient.setQueryData<TagCategory[]>(key, categories =>
        categories?.map(c =>
          c.id !== categoryId
            ? c
            : {
                ...c,
                values: valueIds
                  .map((id, position) => {
                    const value = c.values.find(v => v.id === id);
                    return value ? { ...value, position } : null;
                  })
                  .filter((v): v is TagValue => v !== null),
              },
        ),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => invalidateCategories(queryClient, collectionId),
  });
}
