import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useAuthStore } from '@features/auth/store';
import { post } from '../testing';
import { PostDetailScreen } from './PostDetailScreen';

const mockNavigation = { navigate: jest.fn(), push: jest.fn(), setOptions: jest.fn() };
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
