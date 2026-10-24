import { QueryClient } from '@tanstack/react-query';
import type { Pages } from '@shared/api/pagination';
import { findCachedTrade, onTradeChanged, patchTrade, sideValue, termsProblems, tradeKeys, type Trade } from './api';
import { tradeStatus } from './status';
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
