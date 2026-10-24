import type { BadgeTone } from '@shared/components';
import { i18n } from '@shared/i18n';
import type { Trade } from './api';

type StatusFields = Pick<Trade, 'status' | 'turn' | 'needsYou' | 'closedBy'>;

/**
 * A short label for where a trade stands, from the user's side — what the
 * status badge says. Proposed and accepted trades say whose move it is
 * rather than the raw status, since that's what the user acts on.
 */
export function tradeStatus(trade: StatusFields): { label: string; tone: BadgeTone } {
  const byYou = trade.closedBy === 'you';
  switch (trade.status) {
    case 'proposed':
      return trade.turn === 'you'
        ? { label: i18n.t('trades:status.yourTurn'), tone: 'brand' }
        : { label: i18n.t('trades:status.waitingForReply'), tone: 'neutral' };
    case 'accepted':
      return trade.needsYou
        ? { label: i18n.t('trades:status.confirmReceipt'), tone: 'brand' }
        : { label: i18n.t('trades:status.waitingForPartner'), tone: 'neutral' };
    case 'completed':
      return { label: i18n.t('trades:status.completed'), tone: 'success' };
    case 'declined':
      return { label: i18n.t(byYou ? 'trades:status.declinedByYou' : 'trades:status.declined'), tone: 'danger' };
    case 'withdrawn':
      return { label: i18n.t(byYou ? 'trades:status.withdrawnByYou' : 'trades:status.withdrawn'), tone: 'neutral' };
    case 'expired':
      return { label: i18n.t('trades:status.expired'), tone: 'neutral' };
    case 'cancelled':
      return { label: i18n.t(byYou ? 'trades:status.cancelledByYou' : 'trades:status.cancelled'), tone: 'danger' };
  }
}

type SituationFields = Pick<Trade, 'status' | 'turn' | 'closedBy' | 'closedReason' | 'cancellation' | 'confirmations'> & {
  partner: { displayName: string };
};

/**
 * One sentence saying where the trade stands and what happens next — the
 * first thing on the trade screen, so nobody has to work out whose move it is.
 */
export function tradeSituation(trade: SituationFields): string {
  const name = trade.partner.displayName;
  const byYou = trade.closedBy === 'you';
  switch (trade.status) {
    case 'proposed':
      return trade.turn === 'you' ? i18n.t('trades:situation.yourTurn', { name }) : i18n.t('trades:situation.theirTurn', { name });
    case 'accepted':
      return trade.confirmations.you
        ? i18n.t('trades:situation.acceptedWaiting', { name })
        : i18n.t('trades:situation.acceptedConfirm', { name });
    case 'completed':
      return i18n.t('trades:situation.completed');
    case 'declined':
      return byYou ? i18n.t('trades:situation.declinedByYou') : i18n.t('trades:situation.declined', { name });
    case 'withdrawn':
      return byYou ? i18n.t('trades:situation.withdrawnByYou') : i18n.t('trades:situation.withdrawn', { name });
    case 'expired':
      if (trade.closedReason === 'items_unavailable') return i18n.t('trades:situation.expiredUnavailable');
      if (trade.closedReason === 'blocked') return i18n.t('trades:situation.expiredBlocked');
      return i18n.t('trades:situation.expiredTimedOut');
    case 'cancelled': {
      const reason = trade.cancellation?.reason ?? '';
      return trade.cancellation?.by === 'you'
        ? i18n.t('trades:situation.cancelledByYou', { reason })
        : i18n.t('trades:situation.cancelled', { name, reason });
    }
  }
}
