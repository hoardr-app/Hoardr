import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { post } from '@features/feed/testing';
import { DiscoverScreen } from '@features/wishlist/screens/DiscoverScreen';
import { group, groupEvent } from '../testing';
import { GroupDetailScreen } from './GroupDetailScreen';
import { GroupFormScreen } from './GroupFormScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
  useRoute: () => ({ key: 'Discover', name: 'Discover', params: { segment: 'groups' } }),
}));

const page = <T,>(...data: T[]) => ({ body: { data, nextCursor: null } });
const lego = group('g_lego');
const retro = group('g_retro', { name: 'Retro Game Hunters', myRole: null, memberCount: 2, upcomingEventCount: 0 });

beforeEach(() => {
  Object.values(mockNavigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

const groupQueries: string[] = [];

function groupsRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  groupQueries.length = 0;
  return mockApi({
    'GET /me/events': { body: { data: [], nextCursor: null } },
    'GET /groups': request => {
      const params = new URL(request.url).searchParams;
      groupQueries.push(params.toString());
      if (params.get('q')) return page(retro);
      return params.get('scope') === 'mine' ? page(lego) : page(retro);
    },
    ...extra,
  });
}

test('Discover › Groups: your groups, groups to join, and search', async () => {
  groupsRoutes();
  const { findByRole, getByRole, getByLabelText, queryByRole } = await renderWithProviders(<DiscoverScreen />);

  expect(await findByRole('button', { name: 'LEGO Star Wars Fans, 3 members, 1 upcoming event, Member' })).toBeTruthy();
  expect(getByRole('header', { name: 'Groups to join' })).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Retro Game Hunters, 2 members' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('GroupDetail', { groupId: 'g_retro' });

  await fireEvent.press(getByRole('button', { name: 'New group' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('GroupForm');

  await fireEvent.changeText(getByLabelText('Search groups'), 'retro');
  await waitFor(() => expect(queryByRole('header', { name: 'Your groups' })).toBeNull(), { timeout: 2000 });
  expect(await findByRole('button', { name: 'Retro Game Hunters, 2 members' })).toBeTruthy();
  expect(groupQueries).toContain('scope=all&q=retro');
});

function renderDetail(groupId = 'g_lego') {
  return renderWithProviders(
    <GroupDetailScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'GroupDetail', params: { groupId } }} />,
  );
}

test('a group you are in: its posts, posting in it, members, leaving', async () => {
  const calls = mockApi({
    'GET /groups/{id}': { body: lego },
    'GET /groups/{id}/posts': page(post('p1', { text: 'Welcome!', group: { id: 'g_lego', name: 'LEGO Star Wars Fans' } })),
    'DELETE /groups/{id}/membership': { body: { ...lego, myRole: null, memberCount: 2 } },
    'GET /groups': page(),
    'GET /groups/{id}/members': page(),
    'GET /groups/{id}/events': page(),
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const alert = jest.spyOn(Alert, 'alert');
  const { findByText, getByRole, queryByText, findByRole } = await renderDetail();

  expect(await findByText('Welcome!')).toBeTruthy();
  // Inside the group, posts don't repeat "in <group>".
  expect(queryByText('in LEGO Star Wars Fans')).toBeNull();
  await fireEvent.press(getByRole('button', { name: 'Post in this group' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('PostComposer', { groupId: 'g_lego' });
  await fireEvent.press(getByRole('button', { name: '3 members. Show list' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('GroupMembers', { groupId: 'g_lego' });

  await fireEvent.press(getByRole('button', { name: 'Leave group' }));
  const buttons = alert.mock.calls.at(-1)![2]!;
  await act(async () => buttons.find(b => b.text === 'Leave group')!.onPress!());
  expect(await findByRole('button', { name: 'Join LEGO Star Wars Fans' })).toBeTruthy();
  expect(calls.some(c => c.method === 'DELETE' && c.path === '/groups/g_lego/membership')).toBe(true);
  alert.mockRestore();
});

test('a group you are not in: join it to post', async () => {
  mockApi({
    'GET /groups/{id}': { body: retro },
    'GET /groups/{id}/posts': page(),
    'PUT /groups/{id}/membership': { body: { ...retro, myRole: 'member', memberCount: 3 } },
    'GET /groups': page(),
    'GET /groups/{id}/members': page(),
    'GET /groups/{id}/events': page(),
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const { findByText, getByRole, findByRole, queryByRole } = await renderDetail('g_retro');

  expect(await findByText('Join the group to post in it.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Post in this group' })).toBeNull();
  await fireEvent.press(getByRole('button', { name: 'Join Retro Game Hunters' }));
  expect(await findByRole('button', { name: 'Post in this group' })).toBeTruthy();
  expect(getByRole('button', { name: '3 members. Show list' })).toBeTruthy();
});

test('a deleted group says so', async () => {
  mockApi({
    'GET /groups/{id}': { status: 404, body: { error: { code: 'not_found', message: 'Group not found' } } },
    'GET /groups/{id}/posts': { status: 404, body: { error: { code: 'not_found', message: 'Group not found' } } },
  });
  const { findByText } = await renderDetail('g_gone');
  expect(await findByText('This group doesn’t exist any more.')).toBeTruthy();
});

test('creating a group sends the draft id and opens it; a taken name is shown on the field', async () => {
  let attempt = 0;
  const calls = mockApi({
    'POST /groups': () =>
      ++attempt === 1
        ? { status: 409, body: { error: { code: 'name_taken', message: 'A group with this name already exists' } } }
        : { status: 201, body: group('g_new', { name: 'Funko Pop Vienna', myRole: 'owner' }) },
    'GET /groups': page(),
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const { getByLabelText, getByRole, findByText } = await renderWithProviders(
    <GroupFormScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'GroupForm', params: undefined }} />,
  );

  await fireEvent.changeText(getByLabelText('Name'), 'ab');
  await fireEvent.press(getByRole('button', { name: 'Create group' }));
  expect(await findByText('At least 3 characters.')).toBeTruthy();

  await fireEvent.changeText(getByLabelText('Name'), '  Funko Pop Vienna ');
  await fireEvent.changeText(getByLabelText('What’s it about? (optional)'), 'Pops!');
  await fireEvent.press(getByRole('button', { name: 'Create group' }));
  expect(await findByText('There’s already a group with this name.')).toBeTruthy();

  await fireEvent.press(getByRole('button', { name: 'Create group' }));
  await waitFor(() => expect(mockNavigation.replace).toHaveBeenCalledWith('GroupDetail', { groupId: 'g_new' }));
  const posts = calls.filter(c => c.method === 'POST');
  expect(posts[0].body).toMatchObject({ name: 'Funko Pop Vienna', description: 'Pops!' });
  // The same client id both times: a retry can't create two groups.
  expect((posts[1].body as { id: string }).id).toBe((posts[0].body as { id: string }).id);
});

test('Discover › Groups starts with the events you are going to', async () => {
  groupsRoutes({ 'GET /me/events': page(groupEvent('e_build', { myRsvp: 'going' })) });
  const { findByRole } = await renderWithProviders(<DiscoverScreen />);

  expect(await findByRole('header', { name: 'Your upcoming events' })).toBeTruthy();
  await fireEvent.press(await findByRole('button', { name: /^UCS build night\. .*LEGO Star Wars Fans\. You’re going$/ }));
  expect(mockNavigation.push).toHaveBeenCalledWith('EventDetail', { eventId: 'e_build' });
});
