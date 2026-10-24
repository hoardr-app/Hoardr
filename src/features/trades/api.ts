import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@shared/api/client';
import type { components } from '@shared/api/generated/schema';
import { isPages, updateInPages, useCursorQuery } from '@shared/api/pagination';
import { NOT_PERSISTED } from '@shared/api/queryClient';
import { usePhotoUpload } from '@shared/api/upload';

export type Trade = components['schemas']['Trade'];
export type TradeItem = components['schemas']['TradeItem'];
export type TradeVersion = components['schemas']['TradeVersion'];
export type TradePartner = components['schemas']['TradePartner'];
export type TradeStatus = components['schemas']['TradeStatus'];
export type TradeAction = components['schemas']['TradeAction'];
/** The API's three non-overlapping lists (see GET /trades). */
export type TradeBox = 'action' | 'waiting' | 'closed';

// Every list of trades lives under ['trades'] (the three boxes and the badge
// count), so one trade can be patched in all of them at once; a single trade
// (its screen) is ['trade', id]. All of it is the user's own data, so it's
// saved on the device and readable offline (e.g. at a convention). Trade
// writes are online-only, like the social ones.
export const tradeKeys = {
  all: ['trades'] as const,
  list: (box: TradeBox) => ['trades', box] as const,
  actionCount: ['trades', 'action-count'] as const,
  trade: (tradeId: string) => ['trade', tradeId] as const,
  /** Your items open to trade (persisted); someone else's sit under ['users', id] (not). */
  myTradeable: ['tradeable', 'me'] as const,
  userTradeable: (userId: string) => ['users', userId, 'tradeable-items'] as const,
};

/** The copy of a trade in any cached list — shown instantly when opening it from a list. */
export function findCachedTrade(queryClient: QueryClient, tradeId: string): Trade | undefined {
  return queryClient
    .getQueriesData<unknown>({ queryKey: tradeKeys.all })
    .flatMap(([, data]) => (isPages<Trade>(data) ? data.pages.flatMap(p => p.data) : []))
    .find(t => t.id === tradeId);
}

/** Applies `update` to the trade wherever it's cached. */
export function patchTrade(queryClient: QueryClient, tradeId: string, update: (trade: Trade) => Trade) {
  updateInPages<Trade>(queryClient, tradeKeys.all, tradeId, update);
  queryClient.setQueryData<Trade>(tradeKeys.trade(tradeId), old => (old ? update(old) : old));
}

/**
 * Every trade write returns the whole trade as it is now: show it everywhere
 * right away, then refetch the lists — a change of turn or status moves it to
 * another box, and the badge count may change.
 */
export function onTradeChanged(queryClient: QueryClient, trade: Trade) {
  const before = queryClient.getQueryData<Trade>(tradeKeys.trade(trade.id))?.status;
  queryClient.setQueryData(tradeKeys.trade(trade.id), trade);
  updateInPages<Trade>(queryClient, tradeKeys.all, trade.id, () => trade);
  void queryClient.invalidateQueries({ queryKey: tradeKeys.all });
  refreshItemsIfStatusMoved(queryClient, before, trade.status);
}

/**
 * Accepting locks the items on both sides, cancelling unlocks them, and
 * completing removes what each side gave from their collection — all on the
 * server. When a trade gets there (by your action or, seen on refetch, your
 * partner's), refetch your collections and everything derived from them.
 */
function refreshItemsIfStatusMoved(queryClient: QueryClient, before: TradeStatus | undefined, after: TradeStatus) {
  if (before === after || !['accepted', 'completed', 'cancelled'].includes(after)) return;
  for (const queryKey of [['collections'], ['items'], tradeKeys.myTradeable, ['matches']]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useTrades(box: TradeBox) {
  return useCursorQuery<Trade>({
    queryKey: tradeKeys.list(box),
    fetchPage: async cursor => {
      const { data, error } = await apiClient.GET('/trades', { params: { query: { box, cursor } } });
      if (error) throw error;
      return data;
    },
  });
}

export function useTrade(tradeId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: tradeKeys.trade(tradeId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/trades/{tradeId}', { params: { path: { tradeId } } });
      if (error) throw error;
      // The lists' copies may be older (the partner may have answered since).
      updateInPages<Trade>(queryClient, tradeKeys.all, tradeId, () => data);
      refreshItemsIfStatusMoved(queryClient, queryClient.getQueryData<Trade>(tradeKeys.trade(tradeId))?.status, data.status);
      return data;
    },
    placeholderData: () => findCachedTrade(queryClient, tradeId),
    // The partner can act at any moment (and without FCM there's no push to
    // say so): opening a trade always asks the server, showing the cached copy
    // meanwhile. Found on the emulator — a trade opened from "rated your
    // trade" still showed "hasn't rated yet" from a copy cached a minute before.
    staleTime: 0,
  });
}

/** Like the unread-notification count: re-checked while the app is open, on return to it, and when a push arrives. */
const ACTION_COUNT_POLL_MS = 60 * 1000;

/** Number of trades waiting on the user — for the Trades tab badge. */
export function useTradeActionCount() {
  return useQuery({
    queryKey: tradeKeys.actionCount,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/trades/action-count');
      if (error) throw error;
      return data.count;
    },
    refetchInterval: ACTION_COUNT_POLL_MS,
  });
}

/**
 * Your trade list: everything open to trade, across collections (locked ones
 * have isAvailable false). Server data — an "open to trade" switch flipped
 * offline shows up here once it has synced.
 */
export function useMyTradeableItems() {
  return useQuery({
    queryKey: tradeKeys.myTradeable,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/me/tradeable-items');
      if (error) throw error;
      return data.data;
    },
  });
}

/** What you can ask `userId` for in a trade (null: not known yet). */
export function useUserTradeableItems(userId: string | null) {
  return useQuery({
    ...NOT_PERSISTED,
    queryKey: tradeKeys.userTradeable(userId ?? ''),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/users/{userId}/tradeable-items', { params: { path: { userId: userId! } } });
      if (error) throw error;
      return data.data;
    },
    enabled: !!userId,
  });
}

// ---- writes ----
// Online-only; a lost connection is an error to retry, not a silent pause.
// The draft's client id makes a retry after a lost response safe (the server
// returns the existing trade / version instead of creating another).

export type TradeTermsInput = { id: string; youGive: string[]; youGet: string[]; message: string };

const cleanMessage = (message: string) => message.trim() || null;

export function useProposeTrade() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ partnerId, id, youGive, youGet, message }: TradeTermsInput & { partnerId: string }) => {
      const { data, error } = await apiClient.POST('/trades', { body: { id, partnerId, youGive, youGet, message: cleanMessage(message) } });
      if (error) throw error;
      return data;
    },
    onSuccess: trade => onTradeChanged(queryClient, trade),
  });
}

export function useCounterTrade(tradeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ id, youGive, youGet, message }: TradeTermsInput) => {
      const { data, error } = await apiClient.POST('/trades/{tradeId}/counter', {
        params: { path: { tradeId } },
        body: { id, youGive, youGet, message: cleanMessage(message) },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: trade => onTradeChanged(queryClient, trade),
  });
}

/**
 * Accept / decline / withdraw. Accepting names the version the user saw; if
 * the terms moved on meanwhile (409 offer_changed), or an item went out of
 * reach (item_unavailable), the trade is refetched so the screen shows what's
 * true now.
 */
function useTradeAction(tradeId: string, send: () => Promise<Trade>) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: send,
    onSuccess: trade => onTradeChanged(queryClient, trade),
    onError: () => void queryClient.invalidateQueries({ queryKey: tradeKeys.trade(tradeId) }),
  });
}

const throwIfError = <T>({ data, error }: { data?: T; error?: unknown }): T => {
  if (error) throw error;
  return data as T;
};

export function useAcceptTrade(tradeId: string, versionId: string) {
  return useTradeAction(tradeId, async () =>
    throwIfError(await apiClient.POST('/trades/{tradeId}/accept', { params: { path: { tradeId } }, body: { versionId } })),
  );
}

export function useDeclineTrade(tradeId: string) {
  return useTradeAction(tradeId, async () => throwIfError(await apiClient.POST('/trades/{tradeId}/decline', { params: { path: { tradeId } } })));
}

export function useWithdrawTrade(tradeId: string) {
  return useTradeAction(tradeId, async () => throwIfError(await apiClient.POST('/trades/{tradeId}/withdraw', { params: { path: { tradeId } } })));
}

export function useCancelTrade(tradeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (reason: string) =>
      throwIfError(await apiClient.POST('/trades/{tradeId}/cancel', { params: { path: { tradeId } }, body: { reason: reason.trim() } })),
    onSuccess: trade => onTradeChanged(queryClient, trade),
  });
}

export function useRateTrade(tradeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ score, comment }: { score: number; comment: string }) =>
      throwIfError(
        await apiClient.POST('/trades/{tradeId}/rating', { params: { path: { tradeId } }, body: { score, comment: comment.trim() || null } }),
      ),
    onSuccess: trade => {
      onTradeChanged(queryClient, trade);
      // Your rating shows on the partner's profile.
      void queryClient.invalidateQueries({ queryKey: ['users', trade.partner.id] });
    },
  });
}

/**
 * "I received their items": upload the proof photo (same pipeline as item
 * photos), then confirm with it. `mutate(localPath)` starts it.
 */
export function useConfirmReceived(tradeId: string, onConfirmed?: (trade: Trade) => void) {
  const queryClient = useQueryClient();
  return usePhotoUpload<Trade>({
    requestTicket: async () =>
      throwIfError(
        await apiClient.POST('/trades/{tradeId}/proof-photos/upload-url', { params: { path: { tradeId } }, body: { contentType: 'image/jpeg' } }),
      ),
    finish: async photoKey =>
      throwIfError(await apiClient.POST('/trades/{tradeId}/confirm-received', { params: { path: { tradeId } }, body: { photoKey } })),
    onSuccess: trade => {
      onTradeChanged(queryClient, trade);
      onConfirmed?.(trade);
    },
  });
}

/** What a version changed compared with the one before it, per side. */
export type VersionChanges = {
  give: { added: TradeItem[]; removed: TradeItem[] };
  get: { added: TradeItem[]; removed: TradeItem[] };
};

export function versionChanges(previous: TradeVersion, next: TradeVersion): VersionChanges {
  const diff = (before: TradeItem[], after: TradeItem[]) => ({
    added: after.filter(a => !before.some(b => b.id === a.id)),
    removed: before.filter(b => !after.some(a => a.id === b.id)),
  });
  return { give: diff(previous.youGive, next.youGive), get: diff(previous.youGet, next.youGet) };
}

/** The API error code (e.g. item_unavailable, offer_changed), if it is one. */
export function tradeErrorCode(error: unknown): string | null {
  return (error as { error?: { code?: string } } | null)?.error?.code ?? null;
}

// ---- reading trade terms ----

/** Sum of the known estimated values, and whether any item has none. */
export function sideValue(items: TradeItem[]): { total: number; hasUnknown: boolean } {
  const known = items.filter(i => i.estimatedValue != null).map(i => i.estimatedValue as number);
  return { total: known.reduce((sum, value) => sum + value, 0), hasUnknown: known.length < items.length };
}

/** Items in these terms that can't be traded any more / were edited since they were offered. */
export function termsProblems(items: TradeItem[]): { unavailable: TradeItem[]; changed: TradeItem[] } {
  return { unavailable: items.filter(i => !i.isAvailable), changed: items.filter(i => i.isChanged) };
}
