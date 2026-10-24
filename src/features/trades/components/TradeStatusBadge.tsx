import React from 'react';
import { Badge } from '@shared/components';
import type { Trade } from '../api';
import { tradeStatus } from '../status';

/** Where a trade stands, from the user's side ("Your turn", "Completed", …). */
export function TradeStatusBadge({ trade }: { trade: Pick<Trade, 'status' | 'turn' | 'needsYou' | 'closedBy'> }) {
  const { label, tone } = tradeStatus(trade);
  return <Badge label={label} tone={tone} />;
}
