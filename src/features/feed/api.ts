import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { useCursorQuery, type Pages } from '@shared/api/pagination';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { useAuthStore } from '@features/auth/store';

export type Post = components['schemas']['Post'];
export type Comment = components['schemas']['Comment'];
export type ReactionType = components['schemas']['ReactionType'];
export type FeedScope = 'following' | 'everyone';

export const REACTION_TYPES: ReactionType[] = ['like', 'love', 'fire', 'wow'];
export const REACTION_EMOJI: Record<ReactionType, string> = { like: '👍', love: '❤️', fire: '🔥', wow: '😮' };

// Every list of posts lives under ['feed'] (both feeds and each user's posts),
// so a change to one post can be applied to all of them at once with
// updateInPages(queryClient, feedKeys.all, …). A single post (detail screen)
// is ['posts', id]; its comments ['posts', id, 'comments'].
export const feedKeys = {
  all: ['feed'] as const,
  feed: (scope: FeedScope) => ['feed', scope] as const,
  userPosts: (userId: string) => ['feed', 'user', userId] as const,
  post: (postId: string) => ['posts', postId] as const,
  comments: (postId: string) => ['posts', postId, 'comments'] as const,
};

const PENDING_MODERATION_POLL_MS = 4000;

/** The feeds are saved on the device (first page only), so they show offline. */
export function useFeed(scope: FeedScope) {
  return useCursorQuery<Post>({
    queryKey: feedKeys.feed(scope),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/feed', { params: { query: { scope, cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function useUserPosts(userId: string) {
  const isMe = useAuthStore(s => s.user?.id) === userId;
  return useCursorQuery<Post>({
    ...(isMe ? {} : NOT_PERSISTED),
    queryKey: feedKeys.userPosts(userId),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/users/{userId}/posts', { params: { path: { userId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

/** The copy of a post in any cached list — shown instantly when opening it from a feed. */
export function findCachedPost(queryClient: ReturnType<typeof useQueryClient>, postId: string): Post | undefined {
  return queryClient
    .getQueriesData<Pages<Post>>({ queryKey: feedKeys.all })
    .flatMap(([, data]) => data?.pages.flatMap(p => p.data) ?? [])
    .find(p => p.id === postId);
}

export function usePost(postId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: feedKeys.post(postId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/posts/{postId}', { params: { path: { postId } } });
      if (error) throw error;
      return data;
    },
    placeholderData: () => findCachedPost(queryClient, postId),
    // The author sees their own photo while it's in moderation; poll until it settles.
    refetchInterval: query => (query.state.data?.photo?.moderationStatus === 'pending' ? PENDING_MODERATION_POLL_MS : false),
  });
}

export function useComments(postId: string) {
  return useCursorQuery<Comment>({
    ...NOT_PERSISTED,
    queryKey: feedKeys.comments(postId),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/posts/{postId}/comments', { params: { path: { postId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}
