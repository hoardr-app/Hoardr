import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import { useTradeDraft } from '../draftStore';
import { trade, tradeItem } from '../testing';
import { TradeComposerScreen } from './TradeComposerScreen';

const navigation = { setOptions: jest.fn(), replace: jest.fn(), goBack: jest.fn() };

type Params = { partnerId: string; youGive?: string[]; youGet?: string[] } | { tradeId: string };

function renderComposer(params: Params) {
  return renderWithProviders(<TradeComposerScreen navigation={navigation as never} route={{ key: 'k', name: 'TradeComposer', params }} />);
}

beforeEach(() => {
  Object.values(navigation).forEach(fn => fn.mockClear());
  useTradeDraft.getState().reset();
});

const mira = { id: 'u_mira', displayName: 'Mira K.', avatarUrl: null, bio: null, isMe: false, isBlocked: false };
const xwing = tradeItem('i_xwing', { title: 'X-Wing', estimatedValue: 85 });
const zelda = tradeItem('i_zelda', { title: 'Zelda', isAvailable: false });
const falcon = tradeItem('i_falcon', { title: 'Millennium Falcon', estimatedValue: 850 });
const slave = tradeItem('i_slave', { title: 'Slave I', estimatedValue: 60 });

function proposeRoutes(post: Parameters<typeof mockApi>[0][string]) {
  return mockApi({
    'GET /users/{id}': { body: mira },
    'GET /me/tradeable-items': { body: { data: [xwing, zelda] } },
    'GET /users/{id}/tradeable-items': { body: { data: [falcon, slave] } },
    'POST /trades': post,
  });
}

test('pick both sides, review the exact terms, send — then the trade opens', async () => {
  const calls = proposeRoutes({ status: 201, body: trade('t_new') });
  const { findByRole, getByRole, getByLabelText, queryByRole } = await renderComposer({ partnerId: 'u_mira', youGet: ['i_falcon'] });

  // Pre-selected from where it was opened.
  expect((await findByRole('checkbox', { name: 'Millennium Falcon, Good, worth about $850.00' })).props.accessibilityState).toMatchObject({ checked: true });
  expect(getByRole('button', { name: 'Review offer' }).props.accessibilityState).toMatchObject({ disabled: true });
  // Locked in another trade: listed, but not pickable.
  expect(queryByRole('checkbox', { name: /Zelda/ })).toBeNull();

  await fireEvent.press(await findByRole('checkbox', { name: 'X-Wing, Good, worth about $85.00' }));
  await fireEvent.changeText(getByLabelText('Message (optional)'), '  Sealed, can post tomorrow  ');
  await fireEvent.press(getByRole('button', { name: 'Review offer' }));

  expect(getByRole('header', { name: 'You give to Mira K., 1 item' })).toBeTruthy();
  expect(getByRole('header', { name: 'You get from Mira K., 1 item' })).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Send offer' }));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('TradeDetail', { tradeId: 't_new' }));
  const body = calls.find(c => c.method === 'POST')?.body as Record<string, unknown>;
  expect(body).toMatchObject({ partnerId: 'u_mira', youGive: ['i_xwing'], youGet: ['i_falcon'], message: 'Sealed, can post tomorrow' });
  expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(useTradeDraft.getState().key).toBeNull(); // draft cleared
});

test('an item that went out of reach is dropped and the user picks again', async () => {
  let posts = 0;
  proposeRoutes(() => {
    posts += 1;
    return { status: 409, body: { error: { code: 'item_unavailable', message: 'Some of these items can no longer be traded', details: { itemIds: ['i_slave'] } } } };
  });
  const { findByRole, getByRole, findByText } = await renderComposer({ partnerId: 'u_mira', youGet: ['i_falcon', 'i_slave'], youGive: ['i_xwing'] });

  // Both lists loaded (until then "Review offer" is disabled).
  await findByRole('checkbox', { name: /^X-Wing/ });
  await findByRole('checkbox', { name: /^Slave I/ });
  await fireEvent.press(getByRole('button', { name: 'Review offer' }));
  await fireEvent.press(getByRole('button', { name: 'Send offer' }));

  expect(await findByText('Some of these items can no longer be traded, so they’ve been taken out. Check the offer again.')).toBeTruthy();
  expect(posts).toBe(1);
  expect(useTradeDraft.getState().youGet).toEqual(['i_falcon']);
  expect(getByRole('button', { name: 'Review offer' })).toBeTruthy(); // back to picking
});

test('a counteroffer starts from the current terms and replaces them', async () => {
  const open = trade('t1', { youGive: [xwing], youGet: [falcon, slave], currentVersionId: 'v1' });
  const calls = mockApi({
    'GET /trades/{id}': { body: open },
    'GET /me/tradeable-items': { body: { data: [xwing, zelda] } },
    'GET /users/{id}/tradeable-items': { body: { data: [falcon, slave] } },
    'POST /trades/{id}/counter': { status: 201, body: open },
  });
  const { findByRole, getByRole, getByText } = await renderComposer({ tradeId: 't1' });

  await findByRole('checkbox', { name: /^X-Wing/ });
  const slaveBox = await findByRole('checkbox', { name: 'Slave I, Good, worth about $60.00' });
  expect(slaveBox.props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(slaveBox);
  await fireEvent.press(getByRole('button', { name: 'Review offer' }));

  expect(getByText('These terms replace the current ones. Jonas P. can accept, decline or counter again.')).toBeTruthy();
  await fireEvent.press(getByRole('button', { name: 'Send counteroffer' }));

  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
  const call = calls.find(c => c.method === 'POST');
  expect(call?.path).toBe('/trades/t1/counter');
  expect(call?.body).toMatchObject({ youGive: ['i_xwing'], youGet: ['i_falcon'], message: null });
});

test('a trade that can no longer be countered says so', async () => {
  mockApi({
    'GET /trades/{id}': { body: trade('t1', { turn: 'partner', allowedActions: ['withdraw'] }) },
    'GET /me/tradeable-items': { body: { data: [] } },
    'GET /users/{id}/tradeable-items': { body: { data: [] } },
  });
  const { findByText } = await renderComposer({ tradeId: 't1' });

  expect(await findByText('This trade can’t be countered any more.')).toBeTruthy();
});
