import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { i18n } from '@shared/i18n';
import { uuidv4 } from '@shared/utils/id';
import { assertUniqueName } from './api';
import { commit, withPendingOps } from './sync';

export type TagCategory = components['schemas']['TagCategory'];
export type TagValue = components['schemas']['TagValue'];
export type ItemTag = components['schemas']['ItemTag'];

// Lives under ['collections', id] so it's dropped along with its collection.
// Writes are saved locally and synced later (see ./sync.ts) — the reducers
// there also strip deleted categories/values from cached items.
const tagCategoriesKey = (collectionId: string) => ['collections', collectionId, 'tag-categories'] as const;

// Writes run locally (no network), so they must not pause while offline.
const LOCAL_WRITE = { networkMode: 'always' } as const;

function categoriesOf(queryClient: QueryClient, collectionId: string) {
  return queryClient.getQueryData<TagCategory[]>(tagCategoriesKey(collectionId)) ?? [];
}

function categoryOf(queryClient: QueryClient, collectionId: string, categoryId: string) {
  return categoriesOf(queryClient, collectionId).find(c => c.id === categoryId);
}

export function useTagCategories(collectionId: string | undefined) {
  return useQuery({
    queryKey: tagCategoriesKey(collectionId ?? ''),
    queryFn: () =>
      withPendingOps(
        tagCategoriesKey(collectionId!),
        async () => {
          const { data, error } = await apiClient.GET('/collections/{collectionId}/tag-categories', {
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

export function useCreateTagCategory(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async (name: string) => {
      assertUniqueName(categoriesOf(queryClient, collectionId).map(c => c.name), name);
      const category: TagCategory = { id: uuidv4(), collectionId, name, values: [] };
      await commit(queryClient, { type: 'tagCategory.create', payload: { category }, description: i18n.t('tags:changes.addCategory', { name }) });
      return category;
    },
  });
}

export function useRenameTagCategory(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ categoryId, name }: { categoryId: string; name: string }) => {
      const others = categoriesOf(queryClient, collectionId).filter(c => c.id !== categoryId);
      assertUniqueName(others.map(c => c.name), name);
      await commit(queryClient, {
        type: 'tagCategory.rename',
        payload: { collectionId, categoryId, name },
        description: i18n.t('tags:changes.renameCategory', { name }),
      });
    },
  });
}

export function useDeleteTagCategory(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async (categoryId: string) => {
      const name = categoryOf(queryClient, collectionId, categoryId)?.name ?? i18n.t('tags:changes.fallbackCategory');
      await commit(queryClient, {
        type: 'tagCategory.delete',
        payload: { collectionId, categoryId },
        description: i18n.t('tags:changes.deleteCategory', { name }),
      });
    },
  });
}

export function useCreateTagValue(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ categoryId, label }: { categoryId: string; label: string }) => {
      const category = categoryOf(queryClient, collectionId, categoryId);
      assertUniqueName((category?.values ?? []).map(v => v.label), label);
      const value: TagValue = { id: uuidv4(), label, position: category?.values.length ?? 0 };
      await commit(queryClient, {
        type: 'tagValue.create',
        payload: { collectionId, categoryId, value },
        description: i18n.t('tags:changes.addValue', { label, category: category?.name ?? i18n.t('tags:changes.fallbackTags') }),
      });
      return value;
    },
  });
}

export function useRenameTagValue(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ categoryId, valueId, label }: { categoryId: string; valueId: string; label: string }) => {
      const others = (categoryOf(queryClient, collectionId, categoryId)?.values ?? []).filter(v => v.id !== valueId);
      assertUniqueName(others.map(v => v.label), label);
      await commit(queryClient, {
        type: 'tagValue.rename',
        payload: { collectionId, categoryId, valueId, label },
        description: i18n.t('tags:changes.renameValue', { label }),
      });
    },
  });
}

export function useDeleteTagValue(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ categoryId, valueId }: { categoryId: string; valueId: string }) => {
      const label =
        categoryOf(queryClient, collectionId, categoryId)?.values.find(v => v.id === valueId)?.label ?? i18n.t('tags:changes.fallbackTag');
      await commit(queryClient, {
        type: 'tagValue.delete',
        payload: { collectionId, categoryId, valueId },
        description: i18n.t('tags:changes.deleteValue', { label }),
      });
    },
  });
}

/** The new order shows immediately (it's applied locally first), so a drag never snaps back. */
export function useReorderTagValues(collectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    ...LOCAL_WRITE,
    mutationFn: async ({ categoryId, valueIds }: { categoryId: string; valueIds: string[] }) => {
      const name = categoryOf(queryClient, collectionId, categoryId)?.name ?? i18n.t('tags:changes.fallbackTags');
      await commit(queryClient, {
        type: 'tagValue.reorder',
        payload: { collectionId, categoryId, valueIds },
        description: i18n.t('tags:changes.reorder', { category: name }),
      });
    },
  });
}
