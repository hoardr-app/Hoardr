import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { useAuthStore } from '@features/auth/store';

export type Badge = components['schemas']['Badge'];
export type UserBadge = components['schemas']['UserBadge'];
export type BadgeCategory = components['schemas']['BadgeCategory'];

// Badges are defined and awarded by the server; the app only shows them.
// Under ['users', id] like the rest of a profile, so a block or a profile
// refresh covers them too. Your own are saved on the device; others' aren't.
export const badgeKeys = {
  user: (userId: string) => ['users', userId, 'badges'] as const,
};

/**
 * A user's badges. Your own list has every badge — earned first (newest
 * first), then the rest with your progress; someone else's only what they've
 * earned.
 */
export function useUserBadges(userId: string) {
  const isMe = useAuthStore(s => s.user?.id) === userId;
  return useQuery({
    ...(isMe ? {} : NOT_PERSISTED),
    queryKey: badgeKeys.user(userId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/users/{userId}/badges', { params: { path: { userId } } });
      if (error) throw error;
      return data.data;
    },
  });
}

/** Your own copy of one badge (earned or not), for the badge screen. */
export function useMyBadge(badgeId: string) {
  const myId = useAuthStore(s => s.user?.id) ?? '';
  const badges = useUserBadges(myId);
  return { ...badges, badge: badges.data?.find(b => b.badge.id === badgeId) };
}

export const isEarned = (badge: UserBadge) => badge.earnedAt !== null;
