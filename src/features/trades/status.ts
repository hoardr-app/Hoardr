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
