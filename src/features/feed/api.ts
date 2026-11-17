import { useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { appendToPages, prependToPages, removeFromPages, updateInPages, useCursorQuery, type Pages } from '@shared/api/pagination';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { uploadPhoto, type UploadStage } from '@shared/api/upload';
import { uuidv4 } from '@shared/utils/id';
import { useAuthStore } from '@features/auth/store';
import { groupKeys } from '@features/groups/api';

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
export function findCachedPost(queryClient: QueryClient, postId: string): Post | undefined {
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
      // The lists' copies may be older (e.g. comments added since the feed loaded);
      // bring them up to date, so counts match wherever the post shows.
      updateInPages<Post>(queryClient, feedKeys.all, postId, () => data);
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

// ---- writes ----
// Online-only (not queued in the outbox): the UI explains instead of acting
// when offline. Each change is applied to every cached copy of the post —
// both feeds, the author's profile list and the post's own screen.

/** Applies `update` to the post wherever it's cached. */
export function patchPost(queryClient: QueryClient, postId: string, update: (post: Post) => Post) {
  updateInPages<Post>(queryClient, feedKeys.all, postId, update);
  queryClient.setQueryData<Post>(feedKeys.post(postId), old => (old ? update(old) : old));
}

type Reactions = Pick<Post, 'reactionCounts' | 'myReaction'>;

/** The post's reactions after the user's reaction becomes `next` (null = removed). */
export function withMyReaction(post: Reactions, next: ReactionType | null): Reactions {
  const reactionCounts = { ...post.reactionCounts };
  if (post.myReaction) reactionCounts[post.myReaction] = Math.max(0, reactionCounts[post.myReaction] - 1);
  if (next) reactionCounts[next] += 1;
  return { reactionCounts, myReaction: next };
}

/** Sets (or with `type: null` removes) your reaction — shown immediately, rolled back if it fails. */
export function useSetReaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ post, type }: { post: Post; type: ReactionType | null }) => {
      const path = { params: { path: { postId: post.id } } };
      const { data, error } = type
        ? await apiClient.PUT('/posts/{postId}/reaction', { ...path, body: { type } })
        : await apiClient.DELETE('/posts/{postId}/reaction', path);
      if (error) throw error;
      return data;
    },
    onMutate: ({ post, type }) => {
      const before: Reactions = { reactionCounts: post.reactionCounts, myReaction: post.myReaction };
      patchPost(queryClient, post.id, p => ({ ...p, ...withMyReaction(p, type) }));
      return { before };
    },
    onError: (_error, { post }, context) => {
      if (context) patchPost(queryClient, post.id, p => ({ ...p, ...context.before }));
    },
    // The server's counts include other people's reactions since we loaded.
    onSuccess: (reactions, { post }) => patchPost(queryClient, post.id, p => ({ ...p, ...reactions })),
  });
}

export function useAddComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (text: string) => {
      // Client id: a retry after a lost response can't post the comment twice.
      const { data, error } = await apiClient.POST('/posts/{postId}/comments', {
        params: { path: { postId } },
        body: { id: uuidv4(), text },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: comment => {
      const comments = queryClient.getQueryData<Pages<Comment>>(feedKeys.comments(postId));
      // Oldest first: the new comment belongs at the very end. If not every page
      // is loaded yet, it'll arrive with the last one instead.
      if (comments && comments.pages[comments.pages.length - 1]?.nextCursor === null) {
        appendToPages(queryClient, feedKeys.comments(postId), comment);
      } else {
        void queryClient.invalidateQueries({ queryKey: feedKeys.comments(postId) });
      }
      patchPost(queryClient, postId, p => ({ ...p, commentCount: p.commentCount + 1 }));
    },
  });
}

/** Your own comment, or any comment on your own post. */
export function useDeleteComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await apiClient.DELETE('/comments/{commentId}', { params: { path: { commentId } } });
      if (error) throw error;
    },
    onSuccess: (_data, commentId) => {
      removeFromPages(queryClient, feedKeys.comments(postId), commentId);
      patchPost(queryClient, postId, p => ({ ...p, commentCount: Math.max(0, p.commentCount - 1) }));
    },
  });
}

export function useDeletePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (post: Post) => {
      const { error } = await apiClient.DELETE('/posts/{postId}', { params: { path: { postId: post.id } } });
      if (error) throw error;
    },
    onSuccess: (_data, post) => {
      // Its own screen closes itself; removing that query here would make it refetch (404) first.
      removeFromPages(queryClient, feedKeys.all, post.id);
      // The author's post count.
      void queryClient.invalidateQueries({ queryKey: ['users', post.author.id, 'profile'] });
    },
  });
}

export const MAX_POST_LENGTH = 2000;

type NewPost = { id: string; text: string; photoPath: string | null; itemId: string | null; groupId?: string | null };

/**
 * Publishes a post: uploads the photo first (if any), then creates the post
 * with the draft's client id. Online-only. The new post goes to the top of
 * your feeds — or, posted in a group, of that group — and your profile.
 */
export function useCreatePost() {
  const queryClient = useQueryClient();
  const myId = useAuthStore(s => s.user?.id);
  const [stage, setStage] = useState<UploadStage>('idle');
  const [progress, setProgress] = useState(0);

  const mutation = useMutation({
    // A lost connection is an error to retry, not a silent pause.
    networkMode: 'always',
    mutationFn: async ({ id, text, photoPath, itemId, groupId = null }: NewPost) => {
      setProgress(0);
      let photoKey: string | null = null;
      if (photoPath) {
        photoKey = await uploadPhoto({
          localPath: photoPath,
          requestTicket: async () => {
            const ticket = await apiClient.POST('/posts/photos/upload-url', { body: { contentType: 'image/jpeg' } });
            if (ticket.error) throw ticket.error;
            return ticket.data;
          },
          onStage: setStage,
          onProgress: setProgress,
        });
      }
      setStage('finishing');
      const { data, error } = await apiClient.POST('/posts', {
        body: { id, text: text.trim(), photoKey, itemId, ...(groupId ? { groupId } : {}) },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: created => {
      if (created.group) {
        prependToPages(queryClient, groupKeys.posts(created.group.id), created);
      } else {
        prependToPages(queryClient, feedKeys.feed('following'), created);
        prependToPages(queryClient, feedKeys.feed('everyone'), created);
      }
      if (myId) {
        prependToPages(queryClient, feedKeys.userPosts(myId), created);
        void queryClient.invalidateQueries({ queryKey: ['users', myId, 'profile'] });
      }
    },
    onSettled: () => setStage('idle'),
  });

  return { ...mutation, stage, progress };
}
