import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { group, groupEvent } from '../testing';
import { EventDetailScreen } from './EventDetailScreen';
import { EventFormScreen } from './EventFormScreen';
import { GroupDetailScreen } from './GroupDetailScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn(), replace: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const page = <T,>(...data: T[]) => ({ body: { data, nextCursor: null } });
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  Object.values(mockNavigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

function renderDetail(eventId = 'e_build') {
  return renderWithProviders(<EventDetailScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'EventDetail', params: { eventId } }} />);
}

test('a member says they are going, and can change their mind', async () => {
  const calls = mockApi({
    'GET /events/{id}': { body: groupEvent('e_build') },
    'GET /groups/{id}': { body: group('g_lego') },
    'PUT /events/{id}/rsvp': { body: groupEvent('e_build', { myRsvp: 'going', goingCount: 3 }) },
    'DELETE /events/{id}/rsvp': { body: groupEvent('e_build', { myRsvp: null, goingCount: 2 }) },
    'GET /me/events': page(),
    'GET /events/{id}/attendees': page(),
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const { findByRole, getByRole, findByText, getByText } = await renderDetail();

  expect(await findByText('UCS build night')).toBeTruthy();
  expect(getByText('The Dice Tower café')).toBeTruthy();
  expect(getByText('Vienna')).toBeTruthy();
  await fireEvent.press(await findByRole('button', { name: 'I’m going to UCS build night' }));
  expect(await findByText('You’re going.')).toBeTruthy();
  expect(getByRole('button', { name: '3 going. Show who' })).toBeTruthy();

  await fireEvent.press(getByRole('button', { name: 'Not going after all' }));
  expect(await findByRole('button', { name: 'I’m going to UCS build night' })).toBeTruthy();
  expect(calls.filter(c => c.path === '/events/e_build/rsvp').map(c => c.method)).toEqual(['PUT', 'DELETE']);

  await fireEvent.press(getByRole('button', { name: '2 going. Show who' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('EventAttendees', { eventId: 'e_build' });
  await fireEvent.press(getByRole('link', { name: 'In LEGO Star Wars Fans. Open the group' }));
  expect(mockNavigation.push).toHaveBeenCalledWith('GroupDetail', { groupId: 'g_lego' });
});

test('someone not in the group is pointed to it; an ended event says so', async () => {
  mockApi({
    'GET /events/{id}': request =>
      request.url.endsWith('e_old')
        ? { body: groupEvent('e_old', { startsAt: new Date(Date.now() - 5 * HOUR).toISOString(), endsAt: new Date(Date.now() - 2 * HOUR).toISOString() }) }
        : { body: groupEvent('e_build') },
    'GET /groups/{id}': { body: group('g_lego', { myRole: null }) },
  });
  const first = await renderDetail();
  expect(await first.findByText('Join LEGO Star Wars Fans to say you’re going.')).toBeTruthy();
  expect(first.queryByRole('button', { name: 'I’m going to UCS build night' })).toBeNull();
  await first.unmount();

  const second = await renderDetail('e_old');
  expect(await second.findByText('This event is over.')).toBeTruthy();
});

test('the creator can edit or delete it from the ⋯ menu', async () => {
  mockApi({
    'GET /events/{id}': { body: groupEvent('e_build', { canEdit: true }) },
    'GET /groups/{id}': { body: group('g_lego') },
    'DELETE /events/{id}': { status: 204 },
    'GET /me/events': page(),
    'GET /groups/{id}/events': page(),
    'GET /groups': page(),
  });
  const alert = jest.spyOn(Alert, 'alert');
  const { findByText } = await renderDetail();
  await findByText('UCS build night');

  const headerRight = mockNavigation.setOptions.mock.calls.at(-1)![0].headerRight as () => React.ReactElement<{ onPress: () => void }>;
  await act(async () => headerRight().props.onPress());
  const menu = alert.mock.calls.at(-1)![2]!;
  expect(menu.map(b => b.text)).toEqual(['Edit event', 'Delete event', 'Cancel']);
  await act(async () => menu[0].onPress!());
  expect(mockNavigation.navigate).toHaveBeenCalledWith('EventForm', { eventId: 'e_build' });

  await act(async () => menu[1].onPress!());
  const confirm = alert.mock.calls.at(-1)![2]!;
  await act(async () => confirm.find(b => b.text === 'Delete')!.onPress!());
  await waitFor(() => expect(mockNavigation.goBack).toHaveBeenCalled());
  alert.mockRestore();
});

test('planning an event: tomorrow 18:00 for 3 hours by default, moved with the steppers', async () => {
  const calls = mockApi({
    'GET /groups/{id}': { body: group('g_lego') },
    'POST /groups/{id}/events': request => request.json().then(body => ({ status: 201, body: groupEvent('e_new', { ...body, id: 'e_new' }) })),
    'GET /groups/{id}/events': page(),
    'GET /me/events': page(),
    'GET /groups': page(),
    'GET /users/{id}/badges': { body: { data: [] } },
  });
  const { getByLabelText, getByRole, findByText } = await renderWithProviders(
    <EventFormScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'EventForm', params: { groupId: 'g_lego' } }} />,
  );

  expect(await findByText('Members of LEGO Star Wars Fans will be told about it. You’re marked as going.')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Plan event' }));
  expect(await findByText('At least 3 characters.')).toBeTruthy();
  expect(await findByText('Say where it is.')).toBeTruthy();

  await fireEvent.changeText(getByLabelText('What’s happening?'), 'Trade night');
  await fireEvent.changeText(getByLabelText('Where?'), 'Café Central');
  await fireEvent.changeText(getByLabelText('City'), 'Vienna');
  // One day later (the screen reader's "increment").
  await fireEvent(getByRole('adjustable', { name: 'Date' }), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await fireEvent.press(getByRole('radio', { name: '2 hours' }));
  await fireEvent.press(getByRole('button', { name: 'Plan event' }));

  await waitFor(() => expect(mockNavigation.replace).toHaveBeenCalledWith('EventDetail', { eventId: 'e_new' }));
  const body = calls.find(c => c.method === 'POST')!.body as { startsAt: string; endsAt: string; title: string; description: null };
  const expected = new Date(Date.now() + 2 * 24 * HOUR);
  expected.setHours(18, 0, 0, 0);
  expect(body).toMatchObject({ title: 'Trade night', location: 'Café Central', city: 'Vienna', description: null, startsAt: expected.toISOString() });
  expect(Date.parse(body.endsAt) - Date.parse(body.startsAt)).toBe(2 * HOUR);
});

test('editing leaves an unchanged start out (it may already have passed)', async () => {
  const started = groupEvent('e_now', { canEdit: true, startsAt: new Date(Date.now() - HOUR).toISOString(), endsAt: new Date(Date.now() + HOUR).toISOString() });
  const calls = mockApi({
    'GET /events/{id}': { body: started },
    'PATCH /events/{id}': request => request.json().then(body => ({ body: { ...started, ...body } })),
    'GET /groups/{id}/events': page(),
    'GET /me/events': page(),
    'GET /groups/{id}': { body: group('g_lego') },
    'GET /groups': page(),
  });
  const { findByLabelText, getByRole } = await renderWithProviders(
    <EventFormScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'EventForm', params: { eventId: 'e_now' } }} />,
  );

  await fireEvent.changeText(await findByLabelText('City'), 'Graz');
  await fireEvent.press(getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(mockNavigation.goBack).toHaveBeenCalled());
  const body = calls.find(c => c.method === 'PATCH')!.body as Record<string, unknown>;
  expect(body.city).toBe('Graz');
  expect('startsAt' in body).toBe(false);
  expect(body.endsAt).toBe(started.endsAt);
});

test('a group shows what is coming up; members can plan an event; past events on request', async () => {
  mockApi({
    'GET /groups/{id}': { body: group('g_lego') },
    'GET /groups/{id}/posts': page(),
    'GET /groups/{id}/events': request =>
      new URL(request.url).searchParams.get('when') === 'past' ? page(groupEvent('e_spring', { title: 'Spring brick swap' }, -30)) : page(groupEvent('e_build', { myRsvp: 'going' })),
  });
  const { findByRole, getByRole, findByText } = await renderWithProviders(
    <GroupDetailScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'GroupDetail', params: { groupId: 'g_lego' } }} />,
  );

  await fireEvent.press(await findByRole('button', { name: /^UCS build night\. .*You’re going$/ }));
  expect(mockNavigation.push).toHaveBeenCalledWith('EventDetail', { eventId: 'e_build' });
  await fireEvent.press(getByRole('button', { name: 'Plan an event' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('EventForm', { groupId: 'g_lego' });
  await fireEvent.press(getByRole('button', { name: 'Show past events' }));
  expect(await findByText('Spring brick swap')).toBeTruthy();
});
