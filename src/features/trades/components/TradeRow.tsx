import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatRelativeTime } from '@shared/utils/format';
import type { Trade, TradeItem } from '../api';
import { tradeStatus } from '../status';
import { TradeStatusBadge } from './TradeStatusBadge';

const titles = (items: TradeItem[]) => items.map(i => i.title).join(', ');

/** A trade in the Trades tab: who with, where it stands, and the current terms in one line. */
export function TradeRow({ trade, onPress }: { trade: Trade; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const give = titles(trade.youGive);
  const get = titles(trade.youGet);
  const label = t('tab.rowA11y', {
    status: tradeStatus(trade).label,
    name: trade.partner.displayName,
    give,
    get,
    time: formatRelativeTime(trade.updatedAt, { long: true }),
  });

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {({ pressed }) => (
        <Card style={{ gap: theme.spacing.sm, opacity: pressed ? 0.85 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Avatar uri={trade.partner.avatarUrl} name={trade.partner.displayName} size="sm" />
            <Text style={{ flex: 1, fontWeight: theme.typography.weights.bold }} numberOfLines={1}>
              {trade.partner.displayName}
            </Text>
            <Text variant="caption" color="secondary">
              {formatRelativeTime(trade.updatedAt)}
            </Text>
          </View>
          <Text numberOfLines={2}>{t('tab.summary', { give, get })}</Text>
          <TradeStatusBadge trade={trade} />
        </Card>
      )}
    </Pressable>
  );
}
