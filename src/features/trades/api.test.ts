import { QueryClient } from '@tanstack/react-query';
import type { Pages } from '@shared/api/pagination';
import { findCachedTrade, onTradeChanged, patchTrade, sideValue, termsProblems, tradeKeys, versionChanges, type Trade } from './api';
import { tradeSituation, tradeStatus } from './status';
import { trade, tradeItem } from './testing';

const pagesOf = (...trades: Trade[]): Pages<Trade> => ({ pages: [{ data: trades, nextCursor: null }], pageParams: [undefined] });

function seededClient() {
  // gcTime: Infinity — no cache-GC timers to keep Jest from exiting.
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  queryClient.setQueryData(tradeKeys.list('action'), pagesOf(trade('t1'), trade('t2')));
  queryClient.setQueryData(tradeKeys.list('closed'), pagesOf(trade('t3', { status: 'declined', turn: null })));
  queryClient.setQueryData(tradeKeys.actionCount, 2);
  queryClient.setQueryData(tradeKeys.trade('t1'), trade('t1'));
  return queryClient;
}

test('sideValue adds up the known values and says whether any are missing', () => {
  expect(sideValue([tradeItem('a', { estimatedValue: 10 }), tradeItem('b', { estimatedValue: 5.5 })])).toEqual({ total: 15.5, hasUnknown: false });
  expect(sideValue([tradeItem('a', { estimatedValue: 10 }), tradeItem('b')])).toEqual({ total: 10, hasUnknown: true });
  expect(sideValue([])).toEqual({ total: 0, hasUnknown: false });
});

test('termsProblems lists unavailable and edited items', () => {
  const gone = tradeItem('gone', { isAvailable: false });
  const edited = tradeItem('edited', { isChanged: true });
  expect(termsProblems([tradeItem('ok'), gone, edited])).toEqual({ unavailable: [gone], changed: [edited] });
});

test('findCachedTrade finds a trade in any list, ignoring the badge count stored alongside', () => {
  const queryClient = seededClient();
  expect(findCachedTrade(queryClient, 't3')?.status).toBe('declined');
  expect(findCachedTrade(queryClient, 'nope')).toBeUndefined();
});

test('patchTrade updates every cached copy of the trade and nothing else', () => {
  const queryClient = seededClient();
  patchTrade(queryClient, 't1', t => ({ ...t, turn: 'partner' }));

  const action = queryClient.getQueryData<Pages<Trade>>(tradeKeys.list('action'))!.pages[0].data;
  expect(action.map(t => t.turn)).toEqual(['partner', 'you']);
  expect(queryClient.getQueryData<Trade>(tradeKeys.trade('t1'))?.turn).toBe('partner');
  expect(queryClient.getQueryData(tradeKeys.actionCount)).toBe(2);
});

test('onTradeChanged shows the server copy everywhere and refetches the lists', () => {
  const queryClient = seededClient();
  const accepted = trade('t2', { status: 'accepted', turn: null, allowedActions: ['confirm_received', 'cancel'] });
  onTradeChanged(queryClient, accepted);

  expect(queryClient.getQueryData<Trade>(tradeKeys.trade('t2'))).toEqual(accepted);
  expect(queryClient.getQueryData<Pages<Trade>>(tradeKeys.list('action'))!.pages[0].data[1]).toEqual(accepted);
  expect(queryClient.getQueryState(tradeKeys.list('action'))?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(tradeKeys.actionCount)?.isInvalidated).toBe(true);
});

test.each([
  [{ status: 'proposed', turn: 'you', needsYou: true, closedBy: null }, 'Your turn', 'brand'],
  [{ status: 'proposed', turn: 'partner', needsYou: false, closedBy: null }, 'Waiting for reply', 'neutral'],
  [{ status: 'accepted', turn: null, needsYou: true, closedBy: null }, 'Confirm receipt', 'brand'],
  [{ status: 'accepted', turn: null, needsYou: false, closedBy: null }, 'Waiting for partner', 'neutral'],
  [{ status: 'completed', turn: null, needsYou: false, closedBy: null }, 'Completed', 'success'],
  [{ status: 'declined', turn: null, needsYou: false, closedBy: 'you' }, 'You declined', 'danger'],
  [{ status: 'declined', turn: null, needsYou: false, closedBy: 'partner' }, 'Declined', 'danger'],
  [{ status: 'withdrawn', turn: null, needsYou: false, closedBy: 'partner' }, 'Withdrawn', 'neutral'],
  [{ status: 'expired', turn: null, needsYou: false, closedBy: null }, 'Expired', 'neutral'],
  [{ status: 'cancelled', turn: null, needsYou: false, closedBy: 'you' }, 'You cancelled', 'danger'],
] as const)('tradeStatus(%j) is %s', (fields, label, tone) => {
  expect(tradeStatus(fields)).toEqual({ label, tone });
});

test('versionChanges says what a counteroffer added and removed on each side', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(id => tradeItem(id));
  const v1 = trade('t').versions[0];
  const before = { ...v1, youGive: [a, b], youGet: [c] };
  const after = { ...v1, id: 'v2', youGive: [a], youGet: [c, d] };
  expect(versionChanges(before, after)).toEqual({ give: { added: [], removed: [b] }, get: { added: [d], removed: [] } });
});

describe('tradeSituation says where things stand and what is next', () => {
  const partner = { displayName: 'Jonas P.' };
  const base = { partner, closedBy: null, closedReason: null, cancellation: null, confirmations: { you: null, partner: null }, turn: null } as const;

  test.each([
    [{ status: 'proposed', turn: 'you' }, 'Jonas P. is waiting for your answer: accept the offer, decline it, or make a counteroffer.'],
    [{ status: 'proposed', turn: 'partner' }, 'Waiting for Jonas P. to answer.'],
    [{ status: 'accepted' }, 'Trade agreed! Once you’ve received Jonas P.’s items, confirm it with a photo of them.'],
    [
      { status: 'accepted', confirmations: { you: { confirmedAt: '2026-10-01T00:00:00Z', photoUrl: null }, partner: null } },
      'You’ve confirmed. Waiting for Jonas P. to confirm they received your items.',
    ],
    [{ status: 'declined', closedBy: 'partner' }, 'Jonas P. declined this offer.'],
    [{ status: 'withdrawn', closedBy: 'you' }, 'You withdrew this offer.'],
    [{ status: 'expired', closedReason: 'timed_out' }, 'Nobody answered within 14 days, so this offer expired.'],
    [{ status: 'expired', closedReason: 'items_unavailable' }, 'Some of its items went into another trade, so this offer expired.'],
    [
      { status: 'cancelled', closedBy: 'partner', cancellation: { by: 'partner', reason: 'Lost in the post', cancelledAt: '2026-10-01T00:00:00Z' } },
      'Jonas P. cancelled this trade: “Lost in the post”',
    ],
  ] as const)('%j', (fields, sentence) => {
    expect(tradeSituation({ ...base, ...fields } as Parameters<typeof tradeSituation>[0])).toBe(sentence);
  });
});

test('a trade moving to accepted, completed or cancelled refreshes your collections (items lock, unlock or leave)', () => {
  const queryClient = seededClient();
  for (const key of [['collections'], ['items', 'i1'], ['tradeable', 'me'], ['matches']]) queryClient.setQueryData(key, []);
  const invalidated = (key: unknown[]) => queryClient.getQueryState(key)?.isInvalidated;

  onTradeChanged(queryClient, trade('t1', { turn: 'partner' })); // still proposed
  expect(invalidated(['items', 'i1'])).toBe(false);

  onTradeChanged(queryClient, trade('t1', { status: 'accepted', turn: null }));
  expect(invalidated(['collections'])).toBe(true);
  expect(invalidated(['items', 'i1'])).toBe(true);
  expect(invalidated(['tradeable', 'me'])).toBe(true);
  expect(invalidated(['matches'])).toBe(true);
});
