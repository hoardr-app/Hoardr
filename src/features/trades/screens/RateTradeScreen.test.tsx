import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { trade } from '../testing';
import { RateTradeScreen } from './RateTradeScreen';

const navigation = { goBack: jest.fn() };

test('pick stars (required) and an optional comment; rating is sent once', async () => {
  const completed = trade('t1', { status: 'completed', turn: null, needsYou: false, allowedActions: ['rate'] });
  const calls = mockApi({
    'GET /trades/{id}': { body: completed },
    'POST /trades/{id}/rating': {
      status: 201,
      body: { ...completed, allowedActions: [], ratings: { you: { score: 4, comment: 'Quick!', createdAt: '2026-10-24T00:00:00Z' }, partner: null } },
    },
    'GET /trades': { body: { data: [], nextCursor: null } },
    'GET /users/{id}': { body: {} },
  });
  const { findByRole, getByRole, getByLabelText, getByTestId, getByText } = await renderWithProviders(
    <RateTradeScreen navigation={navigation as never} route={{ key: 'k', name: 'RateTrade', params: { tradeId: 't1' } }} />,
  );

  expect(await findByRole('header', { name: 'How was trading with Jonas P.?' })).toBeTruthy();
  expect(getByText('Pick 1 to 5 stars.')).toBeTruthy();
  expect(getByRole('button', { name: 'Submit rating' }).props.accessibilityState).toMatchObject({ disabled: true });

  await fireEvent.press(getByTestId('star-4', { includeHiddenElements: true }));
  await fireEvent.changeText(getByLabelText('Comment (optional)'), ' Quick! ');
  await fireEvent.press(getByRole('button', { name: 'Submit rating' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  expect(calls.find(c => c.method === 'POST')?.body).toEqual({ score: 4, comment: 'Quick!' });
});
