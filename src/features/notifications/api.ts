import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { useCursorQuery, type Pages } from '@shared/api/pagination';

export type Notification = components['schemas']['Notification'];

export const notificationKeys = {
  all: ['notifications'] as const,
  list: ['notifications', 'list'] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
};

/**
 * How often the unread count is re-checked while the app is open. Coming back
 * to the app refetches it too (shared/offline/network.ts wireFocusManager),
 * and push notifications (Phase B8) will refresh it the moment one arrives.
 */
const UNREAD_POLL_MS = 60 * 1000;

export function useNotifications() {
  return useCursorQuery<Notification>({
    queryKey: notificationKeys.list,
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/notifications', { params: { query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/notifications/unread-count');
      if (error) throw error;
      return data.count;
    },
    refetchInterval: UNREAD_POLL_MS,
  });
}

/** Marks the given notifications read (all of them when `ids` is omitted). Shown immediately. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: string[]) => {
      const { data, error } = await apiClient.POST('/notifications/read', { body: ids ? { ids } : {} });
      if (error) throw error;
      return data.count;
    },
    onMutate: async ids => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount });
      const now = new Date().toISOString();
      const wanted = ids ? new Set(ids) : null;
      let newlyRead = 0;
      queryClient.setQueryData<Pages<Notification>>(notificationKeys.list, old =>
        old
          ? {
              ...old,
              pages: old.pages.map(page => ({
                ...page,
                data: page.data.map(n => {
                  if (n.readAt || (wanted && !wanted.has(n.id))) return n;
                  newlyRead += 1;
                  return { ...n, readAt: now };
                }),
              })),
            }
          : old,
      );
      queryClient.setQueryData<number>(notificationKeys.unreadCount, count =>
        count === undefined ? count : wanted ? Math.max(0, count - newlyRead) : 0,
      );
    },
    onSuccess: count => queryClient.setQueryData(notificationKeys.unreadCount, count),
    // On failure the next refetch shows the server's truth again.
    onError: () => void queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}
