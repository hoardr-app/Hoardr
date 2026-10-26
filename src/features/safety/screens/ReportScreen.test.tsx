import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { ReportScreen } from './ReportScreen';

const navigation = { goBack: jest.fn() };

function renderReport(params: RootStackParamList['Report']) {
  return renderWithProviders(<ReportScreen navigation={navigation as never} route={{ key: 'k', name: 'Report', params }} />);
}

const postReport = {
  targetType: 'post' as const,
  targetId: 'p1',
  subject: 'A post by Mira K.',
  user: { id: 'u_mira', name: 'Mira K.' },
};

beforeEach(() => navigation.goBack.mockClear());
afterEach(() => jest.restoreAllMocks());

test('pick a reason, add details, send; then the thanks offers to block the person', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(b => b.style === 'destructive')?.onPress?.();
  });
  const calls = mockApi({
    'POST /reports': { status: 201, body: { id: 'r1', targetType: 'post', targetId: 'p1', reason: 'scam', details: null, status: 'open', createdAt: '2026-10-24T00:00:00Z' } },
    'PUT /users/{id}/block': { status: 204 },
  });
  const { getByText, getByRole, getByLabelText, findByText } = await renderReport(postReport);

  expect(getByText('Reporting: A post by Mira K.')).toBeTruthy();
  expect(getByText('Mira K. isn’t told who reported it.')).toBeTruthy();
  expect(getByRole('button', { name: 'Send report' }).props.accessibilityState).toMatchObject({ disabled: true });

  await fireEvent.press(getByRole('radio', { name: 'Scam or fraud' }));
  await fireEvent.changeText(getByLabelText('Details (optional)'), '  Asked me to pay outside the app ');
  await fireEvent.press(getByRole('button', { name: 'Send report' }));

  expect(await findByText('Thanks for reporting')).toBeTruthy();
  const sent = calls.find(c => c.method === 'POST')?.body as Record<string, unknown>;
  expect(sent).toMatchObject({ targetType: 'post', targetId: 'p1', reason: 'scam', details: 'Asked me to pay outside the app' });
  expect(sent.id).toMatch(/^[0-9a-f-]{36}$/);

  await fireEvent.press(getByRole('button', { name: 'Block Mira K.' }));
  expect(alert).toHaveBeenCalledWith('Block Mira K.?', expect.stringContaining('They aren’t told.'), expect.any(Array));
  await waitFor(() => expect(calls.some(c => c.method === 'PUT' && c.path === '/users/u_mira/block')).toBe(true));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
});

test('"Something else" needs details', async () => {
  mockApi({});
  const { getByRole, getByLabelText, getByText } = await renderReport({ targetType: 'item', targetId: 'i1', subject: '“X-Wing”' });

  await fireEvent.press(getByRole('radio', { name: 'Something else' }));
  expect(getByText('Tell us what’s wrong.')).toBeTruthy();
  expect(getByRole('button', { name: 'Send report' }).props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.changeText(getByLabelText('Details'), 'Photo is from a store listing');
  expect(getByRole('button', { name: 'Send report' }).props.accessibilityState).toMatchObject({ disabled: false });
  // No person behind it to block or name.
  expect(getByText('Nobody is told who reported it.')).toBeTruthy();
});
