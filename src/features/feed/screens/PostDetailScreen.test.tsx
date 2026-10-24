import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { post } from '../testing';
import { FeedScreen } from './FeedScreen';
import { PostDetailScreen } from './PostDetailScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

function renderScreen() {
  return renderWithProviders(
    <PostDetailScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'PostDetail', params: { postId: 'p1' } }} />,
  );
}

const comment = (id: string, text: string) => ({
  id,
  postId: 'p1',
  author: { id: 'u_jonas', displayName: 'Jonas P.', avatarUrl: null },
  text,
  createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
});

beforeEach(() => {
  Object.values(mockNavigation).forEach(fn => fn.mockClear());
  useAuthStore.setState({ status: 'signedIn', user: { id: 'u_demo', email: 'demo@hoardr.app', displayName: 'Demo Collector' } });
});

test('shows the post and its comments, oldest first', async () => {
  mockApi({
    'GET /posts/{id}': { body: post('p1', { text: 'Look at this', commentCount: 2 }) },
    'GET /posts/{id}/comments': { body: { data: [comment('c1', 'What did you pay?'), comment('c2', 'Nice!')], nextCursor: null } },
  });
  const { findByText, getByLabelText } = await renderScreen();

  expect(await findByText('Look at this')).toBeTruthy();
  const first = await findByText('What did you pay?');
  expect(first).toBeTruthy();
  expect(getByLabelText('Jonas P., 2 hours ago: Nice!')).toBeTruthy();
});

test('a comment author can be opened', async () => {
  mockApi({
    'GET /posts/{id}': { body: post('p1') },
    'GET /posts/{id}/comments': { body: { data: [comment('c1', 'Hi')], nextCursor: null } },
  });
  const { findByText } = await renderScreen();

  await fireEvent.press(await findByText('Jonas P.'));
  expect(mockNavigation.push).toHaveBeenCalledWith('UserProfile', { userId: 'u_jonas' });
});

test('a deleted post says so', async () => {
  const notFound = { status: 404, body: { error: { code: 'not_found', message: 'Post not found' } } };
  mockApi({ 'GET /posts/{id}': notFound, 'GET /posts/{id}/comments': notFound });
  const { findByText } = await renderScreen();

  expect(await findByText('This post was deleted.')).toBeTruthy();
});

describe('writing', () => {
  // Confirm whatever the alert offers as destructive (Delete).
  const confirmAlerts = () =>
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      const destructive = buttons?.find(b => b.style === 'destructive');
      // "More options" sheet -> pick Delete post, which opens the confirmation.
      destructive?.onPress?.();
    });

  afterEach(() => jest.restoreAllMocks());

  test('adding a comment shows it at the end, bumps the count and clears the box', async () => {
    const calls = mockApi({
      'GET /posts/{id}': { body: post('p1', { commentCount: 1 }) },
      'GET /posts/{id}/comments': { body: { data: [comment('c1', 'First!')], nextCursor: null } },
      'POST /posts/{id}/comments': request =>
        request.json().then(body => ({
          status: 201,
          body: { id: body.id, postId: 'p1', author: { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null }, text: body.text, createdAt: new Date().toISOString() },
        })),
    });
    const { findByText, getByLabelText, getByRole, findByLabelText } = await renderScreen();

    await findByText('First!');
    await fireEvent.changeText(getByLabelText('Add a comment'), '  Great find  ');
    await fireEvent.press(getByRole('button', { name: 'Send' }));

    expect(await findByText('Great find')).toBeTruthy();
    expect(await findByText('2 comments')).toBeTruthy();
    expect((await findByLabelText('Add a comment')).props.value).toBe('');
    const sent = calls.find(c => c.method === 'POST')?.body as { id: string; text: string };
    expect(sent.text).toBe('Great find');
    expect(sent.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('you can delete your own comment; someone else’s on their post can only be reported', async () => {
    confirmAlerts();
    const mine = { ...comment('c2', 'Mine'), author: { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null } };
    const calls = mockApi({
      'GET /posts/{id}': { body: post('p1', { commentCount: 2 }) },
      'GET /posts/{id}/comments': { body: { data: [comment('c1', 'Theirs'), mine], nextCursor: null } },
      'DELETE /comments/{id}': { status: 204 },
    });
    const { findByLabelText, queryByText, findByText } = await renderScreen();

    const theirs = await findByLabelText(/^Jonas P\., .*: Theirs$/);
    expect(theirs.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['activate', 'report']);
    await fireEvent(theirs, 'accessibilityAction', { nativeEvent: { actionName: 'report' } });
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Report', {
      targetType: 'comment',
      targetId: 'c1',
      subject: 'A comment by Jonas P.',
      user: { id: 'u_jonas', name: 'Jonas P.' },
    });

    const own = await findByLabelText(/^Demo Collector, .*: Mine$/);
    await fireEvent(own, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });

    expect(await findByText('1 comment')).toBeTruthy();
    expect(queryByText('Mine')).toBeNull();
    expect(calls.some(c => c.method === 'DELETE' && c.path === '/comments/c2')).toBe(true);
  });

  test('deleting your own post closes its screen', async () => {
    confirmAlerts();
    mockApi({
      'GET /posts/{id}': { body: post('p1', { author: { id: 'u_demo', displayName: 'Demo Collector', avatarUrl: null } }) },
      'GET /posts/{id}/comments': { body: { data: [], nextCursor: null } },
      'DELETE /posts/{id}': { status: 204 },
    });
    const { findByRole } = await renderScreen();

    await fireEvent.press(await findByRole('button', { name: 'More options' }));

    await waitFor(() => expect(mockNavigation.goBack).toHaveBeenCalled());
  });

  test('someone else’s post can be reported, not deleted', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find(b => b.text === 'Report post')?.onPress?.();
    });
    mockApi({
      'GET /posts/{id}': { body: post('p1') },
      'GET /posts/{id}/comments': { body: { data: [], nextCursor: null } },
    });
    const { findByRole } = await renderScreen();

    await fireEvent.press(await findByRole('button', { name: 'More options' }));
    const options = alert.mock.calls[0][2]!.map(b => b.text);
    expect(options).toEqual(['Report post', 'Cancel']);
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Report', {
      targetType: 'post',
      targetId: 'p1',
      subject: 'A post by Mira K.',
      user: { id: 'u_mira', name: 'Mira K.' },
    });
  });
});

test('opening a post brings the feed’s older copy of it up to date', async () => {
  let answerPost: () => void = () => {};
  mockApi({
    'GET /notifications/unread-count': { body: { count: 0 } },
    'GET /feed': { body: { data: [post('p1', { commentCount: 2 })], nextCursor: null } },
    // Someone commented since the feed loaded.
    'GET /posts/{id}': () => new Promise(resolve => (answerPost = () => resolve({ body: post('p1', { commentCount: 3 }) }))),
    'GET /posts/{id}/comments': { body: { data: [], nextCursor: null } },
  });
  const { findAllByText, queryByText } = await renderWithProviders(
    <>
      <FeedScreen />
      <PostDetailScreen navigation={mockNavigation as never} route={{ key: 'k', name: 'PostDetail', params: { postId: 'p1' } }} />
    </>,
  );

  // The post's screen starts from the feed's copy.
  expect(await findAllByText('2 comments')).toHaveLength(2);
  await act(async () => answerPost());

  expect(await findAllByText('3 comments')).toHaveLength(2);
  expect(queryByText('2 comments')).toBeNull();
});
