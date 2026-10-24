import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { mockApi } from '@shared/testing/mockApi';
import { renderWithProviders } from '@shared/testing/render';
import type { Trade } from '../api';
import { trade, tradeItem } from '../testing';
import { TradeDetailScreen } from './TradeDetailScreen';

const navigation = { push: jest.fn(), navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() };

function renderScreen() {
  return renderWithProviders(<TradeDetailScreen navigation={navigation as never} route={{ key: 'k', name: 'TradeDetail', params: { tradeId: 't1' } }} />);
}

// Press whichever button the confirmation dialog offers besides "Keep it".
function confirmAlerts() {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(b => b.style !== 'cancel')?.onPress?.();
  });
}

beforeEach(() => Object.values(navigation).forEach(fn => fn.mockClear()));
afterEach(() => jest.restoreAllMocks());

const charizard = tradeItem('i_charizard', { title: 'Charizard — Base Set 4/102', estimatedValue: 350 });
const blastoise = tradeItem('i_blastoise', { title: 'Blastoise — Base Set 2/102', estimatedValue: 220 });
const pikachu = tradeItem('i_pikachu', { title: 'Pikachu — Base Set 58/102', estimatedValue: 3 });

/** Jonas offered Blastoise for Charizard; you countered without the Pikachu; he asked for it again. Your turn. */
function threeVersions(extra: Partial<Trade> = {}): Trade {
  const v = (id: string, number: number, by: 'you' | 'partner', youGive: (typeof charizard)[], message: string) => ({
    id,
    number,
    by,
    youGive,
    youGet: [blastoise],
    message,
    createdAt: `2026-10-2${number}T10:00:00Z`,
  });
  return trade('t1', {
    youGive: [charizard, pikachu],
    versions: [
      v('v1', 1, 'partner', [charizard, pikachu], 'Blastoise for your Charizard and Pikachu?'),
      v('v2', 2, 'you', [charizard], 'Just the Charizard.'),
      v('v3', 3, 'partner', [charizard, pikachu], 'Throw in the Pikachu and it’s a deal?'),
    ],
    currentVersionId: 'v3',
    ...extra,
  });
}

test('shows who, where it stands, the latest message, the terms and how they got here', async () => {
  mockApi({ 'GET /trades/{id}': { body: threeVersions() } });
  const { findByText, getByText, getByLabelText, getByRole } = await renderScreen();

  expect(await findByText('Trade with Jonas P.')).toBeTruthy();
  expect(getByLabelText('Rated 4.5 out of 5 from 2 ratings')).toBeTruthy();
  expect(getByText('Your turn')).toBeTruthy();
  expect(getByText('Jonas P. is waiting for your answer: accept the offer, decline it, or make a counteroffer.')).toBeTruthy();
  expect(getByText('Jonas P. wrote:')).toBeTruthy();
  expect(getByRole('header', { name: 'You give to Jonas P., 2 items' })).toBeTruthy();

  // History, newest first: each counter says what it changed.
  expect(getByText('Jonas P. countered')).toBeTruthy();
  expect(getByText('Current terms')).toBeTruthy();
  expect(getByText('Added to what you give: Pikachu — Base Set 58/102')).toBeTruthy();
  expect(getByText('You countered')).toBeTruthy();
  expect(getByText('Removed from what you give: Pikachu — Base Set 58/102')).toBeTruthy();
  expect(getByText('Jonas P. made an offer')).toBeTruthy();
  expect(getByText('You give: Charizard — Base Set 4/102, Pikachu — Base Set 58/102 · You get: Blastoise — Base Set 2/102')).toBeTruthy();
  expect(getByText('“Just the Charizard.”')).toBeTruthy();
});

test('accepting restates the terms and sends the version that was on screen', async () => {
  const alert = confirmAlerts();
  const calls = mockApi({
    'GET /trades/{id}': { body: threeVersions() },
    'POST /trades/{id}/accept': { body: threeVersions({ status: 'accepted', turn: null, needsYou: true, allowedActions: ['confirm_received', 'cancel'] }) },
    'GET /trades': { body: { data: [], nextCursor: null } },
  });
  const { findByRole, findByText, queryByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Accept' }));
  expect(alert).toHaveBeenCalledWith(
    'Accept this trade?',
    'You give: Charizard — Base Set 4/102, Pikachu — Base Set 58/102\nYou get: Blastoise — Base Set 2/102\n\nThe items on both sides are then reserved for this trade until it’s done or cancelled.',
    expect.any(Array),
  );
  await waitFor(() => expect(calls.find(c => c.method === 'POST')).toMatchObject({ path: '/trades/t1/accept', body: { versionId: 'v3' } }));
  expect(await findByText('Trade agreed! Once you’ve received Jonas P.’s items, confirm it with a photo of them.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Accept' })).toBeNull();
});

test('if the terms changed meanwhile, accepting refuses and shows the new terms', async () => {
  confirmAlerts();
  let current = threeVersions();
  const calls = mockApi({
    'GET /trades/{id}': () => ({ body: current }),
    'POST /trades/{id}/accept': () => {
      // Jonas withdrew the Pikachu request in the meantime.
      current = threeVersions({ youGive: [charizard], currentVersionId: 'v4' });
      return { status: 409, body: { error: { code: 'offer_changed', message: 'The terms changed', details: { currentVersionId: 'v4' } } } };
    },
  });
  const { findByRole, findByText } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Accept' }));
  expect(await findByText('The terms changed since you looked — they’re updated below. Review them again.')).toBeTruthy();
  expect(await findByRole('header', { name: 'You give to Jonas P., 1 item' })).toBeTruthy();
  expect(calls.filter(c => c.method === 'GET').length).toBeGreaterThan(1);
});

test('counter opens the composer; decline asks first', async () => {
  confirmAlerts();
  const calls = mockApi({
    'GET /trades/{id}': { body: threeVersions() },
    'POST /trades/{id}/decline': { body: threeVersions({ status: 'declined', turn: null, needsYou: false, closedBy: 'you', allowedActions: [] }) },
    'GET /trades': { body: { data: [], nextCursor: null } },
  });
  const { findByRole, getByRole, findByText } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Counter' }));
  expect(navigation.navigate).toHaveBeenCalledWith('TradeComposer', { tradeId: 't1' });

  await fireEvent.press(getByRole('button', { name: 'Decline' }));
  expect(await findByText('You declined this offer.')).toBeTruthy();
  expect(calls.some(c => c.method === 'POST' && c.path === '/trades/t1/decline')).toBe(true);
});

test('waiting on the partner, your own offer can be withdrawn', async () => {
  confirmAlerts();
  const waiting = threeVersions({ turn: 'partner', needsYou: false, allowedActions: ['withdraw'] });
  const calls = mockApi({
    'GET /trades/{id}': { body: waiting },
    'POST /trades/{id}/withdraw': { body: { ...waiting, status: 'withdrawn', turn: null, closedBy: 'you', allowedActions: [] } },
    'GET /trades': { body: { data: [], nextCursor: null } },
  });
  const { findByText, getByRole, queryByRole } = await renderScreen();

  expect(await findByText('Waiting for Jonas P. to answer.')).toBeTruthy();
  expect(queryByRole('button', { name: 'Accept' })).toBeNull();
  await fireEvent.press(getByRole('button', { name: 'Withdraw offer' }));
  expect(await findByText('You withdrew this offer.')).toBeTruthy();
  expect(calls.some(c => c.path === '/trades/t1/withdraw')).toBe(true);
});

test('items open as yours or theirs while the trade is open', async () => {
  mockApi({ 'GET /trades/{id}': { body: trade('t1') } });
  const { findByRole, getByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Charizard — Base Set 4/102, Good, worth about $350.00' }));
  expect(navigation.push).toHaveBeenLastCalledWith('ItemDetail', { itemId: 'i_charizard' });
  await fireEvent.press(getByRole('button', { name: 'Blastoise — Base Set 2/102, Good, worth about $220.00' }));
  expect(navigation.push).toHaveBeenLastCalledWith('PublicItem', { itemId: 'i_blastoise' });
  await fireEvent.press(getByRole('button', { name: 'Open Jonas P.’s profile' }));
  expect(navigation.push).toHaveBeenLastCalledWith('UserProfile', { userId: 'u_jonas' });
});

test('an open offer flags items that can no longer be traded; a closed trade does not link its items', async () => {
  const gone = tradeItem('i_gone', { title: 'Pikachu', isAvailable: false });
  mockApi({ 'GET /trades/{id}': { body: trade('t1', { youGive: [gone] }) } });
  const { findByText, unmount } = await renderScreen();
  expect(await findByText('No longer available')).toBeTruthy();
  await unmount();

  mockApi({ 'GET /trades/{id}': { body: trade('t1', { status: 'completed', turn: null, needsYou: false, expiresAt: null, allowedActions: [] }) } });
  const second = await renderScreen();
  expect(await second.findByText('Trade complete — both sides confirmed.')).toBeTruthy();
  expect(second.queryByRole('button', { name: /Charizard/ })).toBeNull();
  expect(second.queryByText('Current terms')).toBeNull();
});

test('a trade you are not part of (or that does not exist) says so', async () => {
  mockApi({ 'GET /trades/{id}': { status: 404, body: { error: { code: 'not_found', message: 'Trade not found' } } } });
  const { findByText } = await renderScreen();

  expect(await findByText('This trade isn’t available.')).toBeTruthy();
});

describe('after accepting', () => {
  const confirmedAt = '2026-10-23T10:00:00Z';
  const accepted = (extra: Partial<Trade> = {}) =>
    trade('t1', {
      status: 'accepted',
      turn: null,
      needsYou: true,
      expiresAt: null,
      allowedActions: ['confirm_received', 'cancel'],
      confirmations: { you: null, partner: { confirmedAt, photoUrl: 'https://cdn/proof.jpg' } },
      ...extra,
    });

  test('shows who has confirmed, with their proof photo; confirming opens the camera', async () => {
    mockApi({ 'GET /trades/{id}': { body: accepted() } });
    const { findByText, getByText, getByLabelText, getByRole } = await renderScreen();

    expect(await findByText('Trade agreed! Once you’ve received Jonas P.’s items, confirm it with a photo of them.')).toBeTruthy();
    expect(getByText('Not confirmed yet')).toBeTruthy();
    expect(getByText('Jonas P. received your items')).toBeTruthy();
    expect(getByLabelText('Jonas P.’s proof photo').props.source).toEqual({ uri: 'https://cdn/proof.jpg' });

    await fireEvent.press(getByRole('button', { name: 'I received their items' }));
    expect(navigation.navigate).toHaveBeenCalledWith('TradeProofCapture', { tradeId: 't1' });
  });

  test('a partner photo still in review says so', async () => {
    mockApi({ 'GET /trades/{id}': { body: accepted({ confirmations: { you: null, partner: { confirmedAt, photoUrl: null } } }) } });
    const { findByText } = await renderScreen();
    expect(await findByText('Their photo is waiting for review.')).toBeTruthy();
  });

  test('cancelling needs a reason, which is sent', async () => {
    const calls = mockApi({
      'GET /trades/{id}': { body: accepted() },
      'POST /trades/{id}/cancel': {
        body: accepted({
          status: 'cancelled',
          needsYou: false,
          allowedActions: [],
          closedBy: 'you',
          cancellation: { by: 'you', reason: 'Couldn’t meet up', cancelledAt: confirmedAt },
        }),
      },
      'GET /trades': { body: { data: [], nextCursor: null } },
      'GET /collections': { body: { data: [] } },
      'GET /me/tradeable-items': { body: { data: [] } },
      'GET /matches/suggested': { body: { data: [] } },
    });
    const { findByRole, getByRole, getByLabelText, findByText } = await renderScreen();

    await fireEvent.press(await findByRole('button', { name: 'Cancel trade' }));
    expect(getByRole('button', { name: 'Cancel the trade' }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(getByLabelText('Why are you cancelling?'), '  Couldn’t meet up ');
    await fireEvent.press(getByRole('button', { name: 'Cancel the trade' }));

    expect(await findByText('You cancelled this trade: “Couldn’t meet up”')).toBeTruthy();
    expect(calls.find(c => c.method === 'POST')?.body).toEqual({ reason: 'Couldn’t meet up' });
  });
});

describe('once completed', () => {
  const completed = (extra: Partial<Trade> = {}) =>
    trade('t1', {
      status: 'completed',
      turn: null,
      needsYou: false,
      expiresAt: null,
      allowedActions: ['rate'],
      ratings: { you: null, partner: { score: 5, comment: 'Smooth trade!', createdAt: '2026-10-23T10:00:00Z' } },
      ...extra,
    });
  const collection = (id: string, name: string) => ({
    id,
    userId: 'u_demo',
    name,
    visibility: 'public',
    isTradeable: true,
    itemKind: 'physical',
    itemCount: 0,
    totalEstimatedValue: 0,
    coverPhotoUrl: null,
    createdAt: '2026-01-01T00:00:00Z',
  });

  test('what you received can be added to a collection, pre-filled', async () => {
    mockApi({
      'GET /trades/{id}': { body: completed() },
      'GET /collections': { body: { data: [collection('c1', 'Pokémon Cards'), collection('c2', 'Trades')] } },
    });
    const { findByRole, getByRole } = await renderScreen();

    await fireEvent.press(await findByRole('radio', { name: 'Trades' }));
    await fireEvent.press(getByRole('button', { name: 'Add “Blastoise — Base Set 2/102”' }));
    expect(navigation.navigate).toHaveBeenCalledWith('ItemForm', {
      collectionId: 'c2',
      prefill: { title: 'Blastoise — Base Set 2/102', conditionGrade: 'good', estimatedValue: 220 },
    });
  });

  test('without a collection, it offers to create one', async () => {
    mockApi({ 'GET /trades/{id}': { body: completed() }, 'GET /collections': { body: { data: [] } } });
    const { findByRole } = await renderScreen();

    await fireEvent.press(await findByRole('button', { name: 'New collection' }));
    expect(navigation.navigate).toHaveBeenCalledWith('CollectionForm');
  });

  test('ratings both ways: rate yours, see theirs', async () => {
    mockApi({ 'GET /trades/{id}': { body: completed() }, 'GET /collections': { body: { data: [] } } });
    const { findByRole, getByText, getByLabelText } = await renderScreen();

    await fireEvent.press(await findByRole('button', { name: 'Rate Jonas P.' }));
    expect(navigation.navigate).toHaveBeenCalledWith('RateTrade', { tradeId: 't1' });
    expect(getByText('Jonas P.’s rating of you')).toBeTruthy();
    expect(getByLabelText('Rated 5.0 out of 5 from 1 rating')).toBeTruthy();
    expect(getByText('“Smooth trade!”')).toBeTruthy();
  });
});

test('a problem with a trade can be reported (and the partner blocked afterwards)', async () => {
  mockApi({ 'GET /trades/{id}': { body: trade('t1') } });
  const { findByRole } = await renderScreen();

  await fireEvent.press(await findByRole('button', { name: 'Report a problem with this trade' }));
  expect(navigation.navigate).toHaveBeenCalledWith('Report', {
    targetType: 'trade',
    targetId: 't1',
    subject: 'Your trade with Jonas P.',
    user: { id: 'u_jonas', name: 'Jonas P.' },
  });
});

test('a received item already added to the chosen collection says so instead of offering a duplicate', async () => {
  mockApi({
    'GET /trades/{id}': { body: trade('t1', { status: 'completed', turn: null, needsYou: false, expiresAt: null, allowedActions: [] }) },
    'GET /collections': {
      body: {
        data: [{ id: 'c1', userId: 'u_demo', name: 'Pokémon Cards', visibility: 'public', isTradeable: true, itemKind: 'physical', itemCount: 1, totalEstimatedValue: 0, coverPhotoUrl: null, createdAt: '2026-01-01T00:00:00Z' }],
      },
    },
    'GET /collections/{id}/items': {
      body: { data: [{ id: 'i9', collectionId: 'c1', title: 'Blastoise — Base Set 2/102', conditionGrade: 'good', estimatedValue: 220, isOpenToTrade: false, tags: [], photos: [], createdAt: '2026-10-24T00:00:00Z' }] },
    },
  });
  const { findByText, queryByRole } = await renderScreen();

  expect(await findByText('✓ “Blastoise — Base Set 2/102” is in Pokémon Cards')).toBeTruthy();
  expect(queryByRole('button', { name: 'Add “Blastoise — Base Set 2/102”' })).toBeNull();
});
