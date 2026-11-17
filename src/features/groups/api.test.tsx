import React from 'react';
import { Pressable, Text } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mockApi } from '@shared/testing/mockApi';
import type { Pages } from '@shared/api/pagination';
import { useAuthStore } from '@features/auth/store';
import { useCreatePost } from '@features/feed/api';
import { post } from '@features/feed/testing';
import { eventKeys, groupKeys, hasEnded, useSetMembership, useSetRsvp, type Group, type GroupEvent } from './api';
import { group, groupEvent } from './testing';

const page = <T,>(...data: T[]): Pages<T> => ({ pages: [{ data, nextCursor: null }], pageParams: [undefined] });
const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { retry: false } } });

function Action({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text>Go</Text>
    </Pressable>
  );
}

function renderWith(queryClient: QueryClient, ui: React.ReactElement) {
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

function Join({ target, join }: { target: Group; join: boolean }) {
  const setMembership = useSetMembership();
  return <Action onPress={() => setMembership.mutate({ group: target, join })} />;
}

test('joining shows at once in every cached copy, then takes the server copy', async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  mockApi({
    'PUT /groups/{id}/membership': async () => {
      await gate;
      return { body: group('g_retro', { name: 'Retro', myRole: 'member', memberCount: 7 }) };
    },
    'GET /groups': { body: { data: [], nextCursor: null } },
    'GET /groups/{id}/members': { body: { data: [], nextCursor: null } },
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const queryClient = newClient();
  const retro = group('g_retro', { name: 'Retro', myRole: null, memberCount: 5 });
  queryClient.setQueryData(groupKeys.list('suggested'), page(retro));
  queryClient.setQueryData(groupKeys.group('g_retro'), retro);

  const { getByRole } = await renderWith(queryClient, <Join target={retro} join />);
  await fireEvent.press(getByRole('button'));

  const inList = () => queryClient.getQueryData<Pages<Group>>(groupKeys.list('suggested'))!.pages[0].data[0];
  await waitFor(() => expect(inList()).toMatchObject({ myRole: 'member', memberCount: 6 }));
  expect(queryClient.getQueryData(groupKeys.group('g_retro'))).toMatchObject({ myRole: 'member', memberCount: 6 });
  release();
  await waitFor(() => expect(queryClient.getQueryData(groupKeys.group('g_retro'))).toMatchObject({ memberCount: 7 }));
});

test('a failed leave is rolled back', async () => {
  mockApi({
    'DELETE /groups/{id}/membership': { status: 409, body: { error: { code: 'owner_cannot_leave', message: 'nope' } } },
  });
  const queryClient = newClient();
  const lego = group('g_lego', { myRole: 'member', memberCount: 3 });
  queryClient.setQueryData(groupKeys.group('g_lego'), lego);

  const { getByRole } = await renderWith(queryClient, <Join target={lego} join={false} />);
  await fireEvent.press(getByRole('button'));

  await waitFor(() => expect(queryClient.getQueryData(groupKeys.group('g_lego'))).toMatchObject({ myRole: 'member', memberCount: 3 }));
});

function Rsvp({ target, going }: { target: GroupEvent; going: boolean }) {
  const setRsvp = useSetRsvp();
  return <Action onPress={() => setRsvp.mutate({ event: target, going })} />;
}

test('RSVP updates the event in every list and on its screen', async () => {
  const calls = mockApi({
    'PUT /events/{id}/rsvp': { body: groupEvent('e_build', { myRsvp: 'going', goingCount: 3 }) },
    'GET /me/events': { body: { data: [], nextCursor: null } },
    'GET /events/{id}/attendees': { body: { data: [], nextCursor: null } },
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const queryClient = newClient();
  const build = groupEvent('e_build');
  queryClient.setQueryData(eventKeys.group('g_lego', 'upcoming'), page(build, groupEvent('e_swap')));
  queryClient.setQueryData(eventKeys.event('e_build'), build);

  const { getByRole } = await renderWith(queryClient, <Rsvp target={build} going />);
  await fireEvent.press(getByRole('button'));

  await waitFor(() => expect(queryClient.getQueryData(eventKeys.event('e_build'))).toMatchObject({ myRsvp: 'going', goingCount: 3 }));
  const list = queryClient.getQueryData<Pages<GroupEvent>>(eventKeys.group('g_lego', 'upcoming'))!.pages[0].data;
  expect(list.map(e => [e.id, e.myRsvp])).toEqual([
    ['e_build', 'going'],
    ['e_swap', null],
  ]);
  expect(calls[0]).toMatchObject({ method: 'PUT', path: '/events/e_build/rsvp' });
});

function PostInGroup() {
  const create = useCreatePost();
  return <Action onPress={() => create.mutate({ id: 'p_new', text: 'Hi group', photoPath: null, itemId: null, groupId: 'g_lego' })} />;
}

test('a group post goes to the top of its group, not the feeds', async () => {
  const created = post('p_new', { text: 'Hi group', group: { id: 'g_lego', name: 'LEGO Star Wars Fans' } });
  const calls = mockApi({ 'POST /posts': { status: 201, body: created }, 'GET /users/{id}/profile': { body: {} } });
  const queryClient = newClient();
  queryClient.setQueryData(groupKeys.posts('g_lego'), page(post('p_old')));
  queryClient.setQueryData(['feed', 'everyone'], page(post('p_feed')));

  const { getByRole } = await renderWith(queryClient, <PostInGroup />);
  await fireEvent.press(getByRole('button'));

  const ids = (key: readonly unknown[]) => queryClient.getQueryData<Pages<{ id: string }>>(key)!.pages[0].data.map(p => p.id);
  await waitFor(() => expect(ids(groupKeys.posts('g_lego'))).toEqual(['p_new', 'p_old']));
  expect(ids(['feed', 'everyone'])).toEqual(['p_feed']);
  expect(calls[0].body).toMatchObject({ groupId: 'g_lego', text: 'Hi group' });
});

test('hasEnded uses the end time, or the start when there is none', () => {
  const now = Date.parse('2026-11-01T18:00:00Z');
  expect(hasEnded({ startsAt: '2026-11-01T17:00:00Z', endsAt: '2026-11-01T20:00:00Z' }, now)).toBe(false);
  expect(hasEnded({ startsAt: '2026-11-01T17:00:00Z', endsAt: null }, now)).toBe(true);
  expect(hasEnded({ startsAt: '2026-11-02T17:00:00Z', endsAt: null }, now)).toBe(false);
});
