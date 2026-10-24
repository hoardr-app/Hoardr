// Test fixtures for trade data (not used by the app).
import type { Trade, TradeItem } from './api';

export const tradeItem = (id: string, extra: Partial<TradeItem> = {}): TradeItem => ({
  id,
  title: `Item ${id}`,
  conditionGrade: 'good',
  estimatedValue: null,
  photoUrl: null,
  isAvailable: true,
  isChanged: false,
  ...extra,
});

/**
 * A proposed trade with Jonas, your turn: he offered his Blastoise for your
 * Charizard. One version unless overridden.
 */
export const trade = (id: string, extra: Partial<Trade> = {}): Trade => {
  const youGive = extra.youGive ?? [tradeItem('i_charizard', { title: 'Charizard — Base Set 4/102', estimatedValue: 350 })];
  const youGet = extra.youGet ?? [tradeItem('i_blastoise', { title: 'Blastoise — Base Set 2/102', estimatedValue: 220 })];
  return {
    id,
    partner: { id: 'u_jonas', displayName: 'Jonas P.', avatarUrl: null, ratingAverage: 4.5, ratingCount: 2, completedTradeCount: 3 },
    status: 'proposed',
    youGive,
    youGet,
    versions: [{ id: 'v1', number: 1, by: 'partner', youGive, youGet, message: 'Blastoise for your Charizard?', createdAt: '2026-10-20T10:00:00Z' }],
    currentVersionId: 'v1',
    turn: 'you',
    needsYou: true,
    allowedActions: ['accept', 'counter', 'decline'],
    closedBy: null,
    closedReason: null,
    confirmations: { you: null, partner: null },
    cancellation: null,
    ratings: { you: null, partner: null },
    expiresAt: '2026-11-03T10:00:00Z',
    acceptedAt: null,
    completedAt: null,
    createdAt: '2026-10-20T10:00:00Z',
    updatedAt: '2026-10-20T10:00:00Z',
    ...extra,
  };
};
