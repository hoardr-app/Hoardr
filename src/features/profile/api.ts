import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { useCursorQuery, updateInPages } from '@shared/api/pagination';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { usePhotoUpload } from '@shared/api/upload';
import { useAuthStore } from '@features/auth/store';

export type Me = components['schemas']['User'];
export type UserProfile = components['schemas']['UserProfile'];
export type UserListEntry = components['schemas']['UserListEntry'];
export type TradeHistoryEntry = components['schemas']['TradeHistoryEntry'];
export type FollowListKind = 'followers' | 'following';

// Social writes are online-only (not queued in the outbox like collection
// edits): the UI disables them offline. Everything about OTHER users is
// cached for the session but not saved on the device (NOT_PERSISTED); the
// user's own profile is, so the Profile tab works offline.
export const profileKeys = {
  me: ['me'] as const,
  /** Prefix of every user query — follow changes patch list entries under it. */
  users: ['users'] as const,
  profile: (userId: string) => ['users', userId, 'profile'] as const,
  collections: (userId: string) => ['users', userId, 'collections'] as const,
  trades: (userId: string) => ['users', userId, 'trades'] as const,
  followList: (userId: string, kind: FollowListKind) => ['users', userId, kind] as const,
  search: (q: string) => ['users', 'search', q] as const,
};

const useMyId = () => useAuthStore(s => s.user?.id);
const persistFor = (userId: string, myId: string | undefined) => (userId === myId ? {} : NOT_PERSISTED);

/** Mirrors profile edits into the signed-in session (name/avatar shown outside the profile). */
function syncSessionUser(me: Me) {
  void useAuthStore.getState().updateUser({ displayName: me.displayName, avatarUrl: me.avatarUrl ?? null });
}

function onMeChanged(queryClient: QueryClient, me: Me) {
  queryClient.setQueryData(profileKeys.me, me);
  syncSessionUser(me);
  void queryClient.invalidateQueries({ queryKey: profileKeys.profile(me.id) });
  // Posts and comments show the author's name and avatar.
  void queryClient.invalidateQueries({ queryKey: ['feed'] });
}

export function useMe() {
  const query = useQuery({
    queryKey: profileKeys.me,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/me');
      if (error) throw error;
      return data;
    },
  });
  // e.g. a name changed on another device.
  useEffect(() => {
    if (query.data) syncSessionUser(query.data);
  }, [query.data]);
  return query;
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: components['schemas']['UpdateMeRequest']) => {
      const { data, error } = await apiClient.PATCH('/me', { body: patch });
      if (error) throw error;
      return data;
    },
    onSuccess: me => onMeChanged(queryClient, me),
  });
}

export function useUploadAvatar() {
  const queryClient = useQueryClient();
  return usePhotoUpload({
    requestTicket: async () => {
      const { data, error } = await apiClient.POST('/me/avatar/upload-url', { body: { contentType: 'image/jpeg' } });
      if (error) throw error;
      return data;
    },
    finish: async photoKey => {
      const { data, error } = await apiClient.PUT('/me/avatar', { body: { photoKey } });
      if (error) throw error;
      return data;
    },
    onSuccess: me => onMeChanged(queryClient, me),
  });
}

export function useRemoveAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.DELETE('/me/avatar');
      if (error) throw error;
      return data;
    },
    onSuccess: me => onMeChanged(queryClient, me),
  });
}

export function useUserProfile(userId: string) {
  const myId = useMyId();
  return useQuery({
    ...persistFor(userId, myId),
    queryKey: profileKeys.profile(userId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/users/{userId}', { params: { path: { userId } } });
      if (error) throw error;
      return data;
    },
  });
}

/** The user's public collections (for yourself too: it's what others see). */
export function useUserCollections(userId: string) {
  const myId = useMyId();
  return useQuery({
    ...persistFor(userId, myId),
    queryKey: profileKeys.collections(userId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/users/{userId}/collections', { params: { path: { userId } } });
      if (error) throw error;
      return data.data;
    },
  });
}

export function useTradeHistory(userId: string) {
  const myId = useMyId();
  return useCursorQuery<TradeHistoryEntry>({
    ...persistFor(userId, myId),
    queryKey: profileKeys.trades(userId),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/users/{userId}/trades', { params: { path: { userId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function useFollowList(userId: string, kind: FollowListKind) {
  const myId = useMyId();
  return useCursorQuery<UserListEntry>({
    ...persistFor(userId, myId),
    queryKey: profileKeys.followList(userId, kind),
    fetchPage: async cursor => {
      const path = kind === 'followers' ? '/users/{userId}/followers' : '/users/{userId}/following';
      const { data, error } = await apiClient.GET(path, { params: { path: { userId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function useUserSearch(q: string) {
  const query = q.trim();
  return useCursorQuery<UserListEntry>({
    ...NOT_PERSISTED,
    queryKey: profileKeys.search(query),
    enabled: query.length > 0,
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/users', { params: { query: { q: query, cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

type FollowVars = { userId: string; follow: boolean };

/**
 * Follow / unfollow, shown immediately (profile button + counts, and the
 * person's row in any follower/search list), rolled back if it fails.
 */
export function useToggleFollow() {
  const queryClient = useQueryClient();
  const myId = useMyId();

  const apply = (userId: string, follow: boolean) => {
    queryClient.setQueryData<UserProfile>(profileKeys.profile(userId), old =>
      old && old.isFollowing !== follow ? { ...old, isFollowing: follow, followerCount: old.followerCount + (follow ? 1 : -1) } : old,
    );
    updateInPages<UserListEntry>(queryClient, profileKeys.users, userId, entry => ({ ...entry, isFollowing: follow }));
  };

  return useMutation({
    mutationFn: async ({ userId, follow }: FollowVars) => {
      const path = { params: { path: { userId } } };
      const { data, error } = follow ? await apiClient.PUT('/users/{userId}/follow', path) : await apiClient.DELETE('/users/{userId}/follow', path);
      if (error) throw error;
      return data;
    },
    onMutate: async ({ userId, follow }: FollowVars) => {
      await queryClient.cancelQueries({ queryKey: profileKeys.profile(userId) });
      apply(userId, follow);
    },
    onError: (_error, { userId, follow }) => apply(userId, !follow),
    onSuccess: profile => queryClient.setQueryData(profileKeys.profile(profile.id), profile),
    onSettled: () => {
      if (myId) {
        void queryClient.invalidateQueries({ queryKey: profileKeys.profile(myId) });
        void queryClient.invalidateQueries({ queryKey: profileKeys.followList(myId, 'following') });
      }
      void queryClient.invalidateQueries({ queryKey: ['feed', 'following'] });
    },
  });
}
