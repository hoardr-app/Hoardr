import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { removeWhereInPages, useCursorQuery } from '@shared/api/pagination';
import { profileKeys, type UserProfile } from '@features/profile/api';
import { tradeKeys } from '@features/trades/api';
import { wishlistKeys, type Match } from '@features/wishlist/api';

export type ReportTargetType = components['schemas']['ReportTargetType'];
export type ReportReason = components['schemas']['ReportReason'];
export type UserSummary = components['schemas']['UserSummary'];

// Trust & safety (ARCHITECTURE.md §6.4): reporting anything to the
// moderators, and blocking people. Both are required by the app stores for
// apps with user content. Online-only, like the rest of the social layer.

export const REPORT_REASONS: ReportReason[] = ['spam', 'scam', 'offensive', 'harassment', 'inappropriate_photo', 'counterfeit', 'other'];

export const safetyKeys = {
  blocked: ['me', 'blocks'] as const,
};

export type NewReport = { id: string; targetType: ReportTargetType; targetId: string; reason: ReportReason; details: string };

/** Sends a report. The caller's client id makes a retry after a lost response harmless. */
export function useReport() {
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ id, targetType, targetId, reason, details }: NewReport) => {
      const { data, error } = await apiClient.POST('/reports', {
        body: { id, targetType, targetId, reason, details: details.trim() || null },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** The people you've blocked (to unblock them). */
export function useBlockedUsers() {
  return useCursorQuery<UserSummary>({
    queryKey: safetyKeys.blocked,
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/me/blocks', { params: { query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Blocking takes effect on screen at once: everything by that person is
 * dropped from what's cached (feeds, comments, the inbox, people lists,
 * matches), before the refetches bring back the server's view — which also
 * closes any open offers between you.
 */
function hideBlockedUser(queryClient: QueryClient, userId: string) {
  removeWhereInPages<{ author: { id: string } }>(queryClient, ['feed'], post => post.author.id === userId);
  removeWhereInPages<{ author: { id: string } }>(queryClient, ['posts'], comment => comment.author?.id === userId);
  removeWhereInPages<{ actor: { id: string } }>(queryClient, ['notifications'], n => n.actor.id === userId);
  removeWhereInPages<{ id: string }>(queryClient, profileKeys.users, user => user.id === userId);
  // Group members, event attendees, and events they created.
  removeWhereInPages<{ id: string }>(queryClient, ['groups'], member => member.id === userId);
  removeWhereInPages<{ id: string; createdBy?: { id: string } }>(queryClient, ['events'], e => e.id === userId || e.createdBy?.id === userId);
  queryClient.setQueryData<Match[]>(wishlistKeys.matches, matches => matches?.filter(m => m.user.id !== userId));
}

function refreshAfterBlockChange(queryClient: QueryClient, userId: string) {
  for (const queryKey of [['users', userId], safetyKeys.blocked, ['feed'], ['notifications'], wishlistKeys.matches, tradeKeys.all, ['groups'], ['events']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useSetBlocked() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ userId, blocked }: { userId: string; blocked: boolean }) => {
      const path = { params: { path: { userId } } };
      const { error } = blocked ? await apiClient.PUT('/users/{userId}/block', path) : await apiClient.DELETE('/users/{userId}/block', path);
      if (error) throw error;
    },
    onSuccess: (_data, { userId, blocked }) => {
      queryClient.setQueryData<UserProfile>(profileKeys.profile(userId), old =>
        old ? { ...old, isBlocked: blocked, isFollowing: blocked ? false : old.isFollowing } : old,
      );
      if (blocked) hideBlockedUser(queryClient, userId);
      refreshAfterBlockChange(queryClient, userId);
    },
  });
}
