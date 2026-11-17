import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { launchImageLibrary } from 'react-native-image-picker';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { usePostDraft } from '../draftStore';
import { post as postFixture } from '../testing';
import { PostComposerScreen } from './PostComposerScreen';

const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };

function renderScreen(params?: { itemId?: string; groupId?: string }) {
  return renderWithProviders(<PostComposerScreen navigation={navigation as never} route={{ key: 'k', name: 'PostComposer', params }} />);
}

const me = { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null };

beforeEach(() => {
  Object.values(navigation).forEach(fn => fn.mockClear());
  usePostDraft.getState().reset();
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

test('posts the text with the draft’s id, then closes and starts a fresh draft', async () => {
  const draftId = usePostDraft.getState().id;
  const calls = mockApi({
    'POST /posts': request => request.json().then(body => ({ status: 201, body: postFixture(body.id, { author: me, text: body.text }) })),
  });
  const { getByLabelText, getByRole } = await renderScreen();

  expect(getByRole('button', { name: 'Post' }).props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.changeText(getByLabelText('What did you find?'), '  Found a sealed Falcon!  ');
  await fireEvent.press(getByRole('button', { name: 'Post' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  expect(calls.find(c => c.method === 'POST')?.body).toEqual({ id: draftId, text: 'Found a sealed Falcon!', photoKey: null, itemId: null });
  expect(usePostDraft.getState().text).toBe('');
  expect(usePostDraft.getState().id).not.toBe(draftId);
});

test('a failed post keeps the draft and shows why', async () => {
  mockApi({ 'POST /posts': { status: 400, body: { error: { code: 'invalid_request', message: 'Post is invalid' } } } });
  const { getByLabelText, getByRole, findByText } = await renderScreen();

  await fireEvent.changeText(getByLabelText('What did you find?'), 'Hello');
  await fireEvent.press(getByRole('button', { name: 'Post' }));

  expect(await findByText('Post is invalid')).toBeTruthy();
  expect(usePostDraft.getState().text).toBe('Hello');
  expect(navigation.goBack).not.toHaveBeenCalled();
});

test('"Share this find" starts the post linked to the item', async () => {
  mockApi({
    'GET /items/{id}': {
      body: { id: 'item_xwing', collectionId: 'col', title: 'X-Wing', conditionGrade: 'sealed', isOpenToTrade: false, tags: [], photos: [], createdAt: '2026-01-01T00:00:00Z' },
    },
  });
  const { findByLabelText, getByRole } = await renderScreen({ itemId: 'item_xwing' });

  expect(await findByLabelText('Linked item: X-Wing')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Remove item' }));
  expect(usePostDraft.getState().itemId).toBeNull();
});

test('a photo can be chosen from the library, and is enough to post', async () => {
  jest.mocked(launchImageLibrary).mockResolvedValueOnce({ assets: [{ uri: 'content://media/picked.jpg' }] });
  const { getByRole, findByLabelText } = await renderScreen();

  await fireEvent.press(getByRole('button', { name: 'Choose from library' }));

  expect((await findByLabelText('Photo for this post')).props.source).toEqual({ uri: 'content://media/picked.jpg' });
  expect(usePostDraft.getState().photoPath).toBe('content://media/picked.jpg');
  expect(getByRole('button', { name: 'Post' }).props.accessibilityState).toMatchObject({ disabled: false });
});

test('offline: explains, keeps the draft, and won’t post', async () => {
  onlineManager.setOnline(false);
  const { getByLabelText, getByRole, getByText } = await renderScreen();

  await fireEvent.changeText(getByLabelText('What did you find?'), 'Later');

  expect(getByText('You’re offline — posting needs an internet connection. Your draft is kept.')).toBeTruthy();
  expect(getByRole('button', { name: 'Post' }).props.accessibilityState).toMatchObject({ disabled: true });
});

test('posting in a group says where it goes and sends the group', async () => {
  const calls = mockApi({
    'GET /groups/{id}': { body: { id: 'g_lego', name: 'LEGO Star Wars Fans', description: null, owner: me, memberCount: 3, upcomingEventCount: 0, myRole: 'member', createdAt: '2026-10-01T00:00:00Z' } },
    'POST /posts': request =>
      request.json().then(body => ({ status: 201, body: postFixture(body.id, { author: me, text: body.text, group: { id: 'g_lego', name: 'LEGO Star Wars Fans' } }) })),
  });
  const { getByLabelText, getByRole, findByText } = await renderScreen({ groupId: 'g_lego' });

  expect(await findByText('Posting in LEGO Star Wars Fans')).toBeTruthy();
  await fireEvent.changeText(getByLabelText('What did you find?'), 'Hello group');
  await fireEvent.press(getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  expect(calls.find(c => c.method === 'POST')?.body).toMatchObject({ text: 'Hello group', groupId: 'g_lego' });
});
