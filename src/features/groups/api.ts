import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { removeFromPages, updateInPages, useCursorQuery, type Pages } from '@shared/api/pagination';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { useAuthStore } from '@features/auth/store';
import { badgeKeys } from '@features/badges/api';
import type { Post } from '@features/feed/api';

export type Group = components['schemas']['Group'];
export type GroupMember = components['schemas']['GroupMember'];
export type GroupEvent = components['schemas']['Event'];
export type GroupScope = 'mine' | 'suggested' | 'all';
export type EventWhen = 'upcoming' | 'past';
export type GroupFields = { name: string; description: string | null };
export type EventFields = components['schemas']['CreateEventRequest'];

// Groups and events are public and online-only (writes aren't queued in the
// outbox). Your groups and the events you're going to are saved on the
// device so they show offline; everything else is session-only.
//
// Group posts are ordinary posts, cached under ['feed', 'group', id] so the
// feed's helpers (patchPost: reactions, comment counts, deleting) reach them.
export const groupKeys = {
  all: ['groups'] as const,
  lists: ['groups', 'list'] as const,
  list: (scope: GroupScope, q = '') => ['groups', 'list', scope, q] as const,
  group: (groupId: string) => ['groups', groupId] as const,
  members: (groupId: string) => ['groups', groupId, 'members'] as const,
  posts: (groupId: string) => ['feed', 'group', groupId] as const,
};

export const eventKeys = {
  all: ['events'] as const,
  group: (groupId: string, when: EventWhen) => ['events', 'group', groupId, when] as const,
  groupAll: (groupId: string) => ['events', 'group', groupId] as const,
  mine: ['events', 'mine'] as const,
  event: (eventId: string) => ['events', eventId] as const,
  attendees: (eventId: string) => ['events', eventId, 'attendees'] as const,
};

const useMyId = () => useAuthStore(s => s.user?.id);

// ---- groups: reads ----

/** `q` (2+ characters) searches by name. */
export function useGroups(scope: GroupScope, q = '', { enabled = true }: { enabled?: boolean } = {}) {
  const query = q.trim();
  return useCursorQuery<Group>({
    ...(scope === 'mine' && !query ? {} : NOT_PERSISTED),
    queryKey: groupKeys.list(scope, query),
    enabled: enabled && (query === '' || query.length >= 2),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/groups', {
        params: { query: { scope, cursor, ...(query ? { q: query } : {}) } },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** The copy of a group in any cached list — shown instantly when opening it. */
export function findCachedGroup(queryClient: QueryClient, groupId: string): Group | undefined {
  return queryClient
    .getQueriesData<Pages<Group>>({ queryKey: groupKeys.lists })
    .flatMap(([, data]) => data?.pages.flatMap(p => p.data) ?? [])
    .find(g => g.id === groupId);
}

export function useGroup(groupId: string, { enabled = true }: { enabled?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useQuery({
    ...NOT_PERSISTED,
    enabled,
    queryKey: groupKeys.group(groupId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/groups/{groupId}', { params: { path: { groupId } } });
      if (error) throw error;
      updateInPages<Group>(queryClient, groupKeys.lists, groupId, () => data);
      return data;
    },
    placeholderData: () => findCachedGroup(queryClient, groupId),
  });
}

export function useGroupMembers(groupId: string) {
  return useCursorQuery<GroupMember>({
    ...NOT_PERSISTED,
    queryKey: groupKeys.members(groupId),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/groups/{groupId}/members', { params: { path: { groupId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function useGroupPosts(groupId: string) {
  return useCursorQuery<Post>({
    ...NOT_PERSISTED,
    queryKey: groupKeys.posts(groupId),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/groups/{groupId}/posts', { params: { path: { groupId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

// ---- groups: writes ----

/** Shows the server's copy of a group everywhere it's cached. */
export function putGroup(queryClient: QueryClient, group: Group) {
  updateInPages<Group>(queryClient, groupKeys.lists, group.id, () => group);
  queryClient.setQueryData(groupKeys.group(group.id), group);
}

function patchGroup(queryClient: QueryClient, groupId: string, update: (group: Group) => Group) {
  updateInPages<Group>(queryClient, groupKeys.lists, groupId, update);
  queryClient.setQueryData<Group>(groupKeys.group(groupId), old => (old ? update(old) : old));
}

/** `id` is the draft's client id, so a retry can't create the group twice. */
export function useCreateGroup() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ id, ...fields }: GroupFields & { id: string }) => {
      const { data, error } = await apiClient.POST('/groups', { body: { id, ...fields } });
      if (error) throw error;
      return data;
    },
    onSuccess: group => {
      queryClient.setQueryData(groupKeys.group(group.id), group);
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists });
      if (myId) void queryClient.invalidateQueries({ queryKey: badgeKeys.user(myId) });
    },
  });
}

export function useUpdateGroup(groupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (fields: GroupFields) => {
      const { data, error } = await apiClient.PATCH('/groups/{groupId}', { params: { path: { groupId } }, body: fields });
      if (error) throw error;
      return data;
    },
    onSuccess: group => {
      putGroup(queryClient, group);
      // Posts and events show the group's name.
      void queryClient.invalidateQueries({ queryKey: groupKeys.posts(groupId) });
      void queryClient.invalidateQueries({ queryKey: eventKeys.all });
    },
  });
}

/** Owner only. Its posts and events go with it. */
export function useDeleteGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (groupId: string) => {
      const { error } = await apiClient.DELETE('/groups/{groupId}', { params: { path: { groupId } } });
      if (error) throw error;
    },
    onSuccess: (_data, groupId) => {
      // Its own screen closes itself; removing that query here would make it refetch (404) first.
      removeFromPages(queryClient, groupKeys.lists, groupId);
      queryClient.removeQueries({ queryKey: groupKeys.posts(groupId) });
      queryClient.removeQueries({ queryKey: eventKeys.groupAll(groupId) });
      void queryClient.invalidateQueries({ queryKey: eventKeys.mine });
    },
  });
}

/** Join (`join: true`) or leave — shown immediately, rolled back if it fails. */
export function useSetMembership() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ group, join }: { group: Group; join: boolean }) => {
      const path = { params: { path: { groupId: group.id } } };
      const { data, error } = join
        ? await apiClient.PUT('/groups/{groupId}/membership', path)
        : await apiClient.DELETE('/groups/{groupId}/membership', path);
      if (error) throw error;
      return data;
    },
    onMutate: ({ group, join }) => {
      patchGroup(queryClient, group.id, g => ({
        ...g,
        myRole: join ? 'member' : null,
        memberCount: Math.max(0, g.memberCount + (join ? 1 : -1)),
      }));
      return { before: group };
    },
    onError: (_error, { group }, context) => {
      if (context) patchGroup(queryClient, group.id, () => context.before);
    },
    onSuccess: (group, { join }) => {
      putGroup(queryClient, group);
      void queryClient.invalidateQueries({ queryKey: groupKeys.lists });
      void queryClient.invalidateQueries({ queryKey: groupKeys.members(group.id) });
      // Leaving drops your RSVPs; joining may earn a badge.
      void queryClient.invalidateQueries({ queryKey: eventKeys.groupAll(group.id) });
      if (!join) void queryClient.invalidateQueries({ queryKey: eventKeys.mine });
      if (myId) void queryClient.invalidateQueries({ queryKey: badgeKeys.user(myId) });
    },
  });
}

// ---- events: reads ----

export function useGroupEvents(groupId: string, when: EventWhen) {
  return useCursorQuery<GroupEvent>({
    ...NOT_PERSISTED,
    queryKey: eventKeys.group(groupId, when),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/groups/{groupId}/events', {
        params: { path: { groupId }, query: { when, cursor } },
      });
      if (error) throw error;
      return data;
    },
  });
}

/** Upcoming events you're going to — saved on the device. */
export function useMyEvents() {
  return useCursorQuery<GroupEvent>({
    queryKey: eventKeys.mine,
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/me/events', { params: { query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function findCachedEvent(queryClient: QueryClient, eventId: string): GroupEvent | undefined {
  return queryClient
    .getQueriesData<unknown>({ queryKey: eventKeys.all })
    .flatMap(([, data]) => ((data as Pages<GroupEvent> | undefined)?.pages ?? []).flatMap(p => p.data))
    .find(e => e.id === eventId && 'startsAt' in e);
}

export function useEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: eventKeys.event(eventId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/events/{eventId}', { params: { path: { eventId } } });
      if (error) throw error;
      updateInPages<GroupEvent>(queryClient, eventKeys.all, eventId, () => data);
      return data;
    },
    placeholderData: () => findCachedEvent(queryClient, eventId),
  });
}

export function useEventAttendees(eventId: string) {
  return useCursorQuery<components['schemas']['UserListEntry']>({
    ...NOT_PERSISTED,
    queryKey: eventKeys.attendees(eventId),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/events/{eventId}/attendees', { params: { path: { eventId }, query: { cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

// ---- events: writes ----

function patchEvent(queryClient: QueryClient, eventId: string, update: (event: GroupEvent) => GroupEvent) {
  updateInPages<GroupEvent>(queryClient, eventKeys.all, eventId, update);
  queryClient.setQueryData<GroupEvent>(eventKeys.event(eventId), old => (old ? update(old) : old));
}

function onEventsChanged(queryClient: QueryClient, groupId: string) {
  void queryClient.invalidateQueries({ queryKey: eventKeys.groupAll(groupId) });
  void queryClient.invalidateQueries({ queryKey: eventKeys.mine });
  // The group's upcoming-event count.
  void queryClient.invalidateQueries({ queryKey: groupKeys.group(groupId) });
  void queryClient.invalidateQueries({ queryKey: groupKeys.lists });
}

/** `id` is the draft's client id. You're marked as going. */
export function useCreateEvent(groupId: string) {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (fields: EventFields & { id: string }) => {
      const { data, error } = await apiClient.POST('/groups/{groupId}/events', { params: { path: { groupId } }, body: fields });
      if (error) throw error;
      return data;
    },
    onSuccess: event => {
      queryClient.setQueryData(eventKeys.event(event.id), event);
      onEventsChanged(queryClient, groupId);
      if (myId) void queryClient.invalidateQueries({ queryKey: badgeKeys.user(myId) });
    },
  });
}

export function useUpdateEvent(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (fields: Partial<EventFields>) => {
      const { data, error } = await apiClient.PATCH('/events/{eventId}', { params: { path: { eventId } }, body: fields });
      if (error) throw error;
      return data;
    },
    onSuccess: event => {
      patchEvent(queryClient, event.id, () => event);
      onEventsChanged(queryClient, event.group.id);
    },
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (event: GroupEvent) => {
      const { error } = await apiClient.DELETE('/events/{eventId}', { params: { path: { eventId: event.id } } });
      if (error) throw error;
    },
    onSuccess: (_data, event) => {
      removeFromPages(queryClient, eventKeys.all, event.id);
      onEventsChanged(queryClient, event.group.id);
    },
  });
}

/** Going (`going: true`) or not — shown immediately, rolled back if it fails. */
export function useSetRsvp() {
  const queryClient = useQueryClient();
  const myId = useMyId();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ event, going }: { event: GroupEvent; going: boolean }) => {
      const path = { params: { path: { eventId: event.id } } };
      const { data, error } = going ? await apiClient.PUT('/events/{eventId}/rsvp', path) : await apiClient.DELETE('/events/{eventId}/rsvp', path);
      if (error) throw error;
      return data;
    },
    onMutate: ({ event, going }) => {
      patchEvent(queryClient, event.id, e => ({
        ...e,
        myRsvp: going ? 'going' : null,
        goingCount: Math.max(0, e.goingCount + (going ? 1 : -1)),
      }));
      return { before: event };
    },
    onError: (_error, { event }, context) => {
      if (context) patchEvent(queryClient, event.id, () => context.before);
    },
    onSuccess: event => {
      patchEvent(queryClient, event.id, () => event);
      void queryClient.invalidateQueries({ queryKey: eventKeys.mine });
      void queryClient.invalidateQueries({ queryKey: eventKeys.attendees(event.id) });
      if (myId) void queryClient.invalidateQueries({ queryKey: badgeKeys.user(myId) });
    },
  });
}

/** Has the event ended? (No end time: once it has started.) */
export function hasEnded(event: Pick<GroupEvent, 'startsAt' | 'endsAt'>, now = Date.now()): boolean {
  return Date.parse(event.endsAt ?? event.startsAt) <= now;
}
