import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, Card, StarRating, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatDate } from '@shared/utils/format';
import type { TradeHistoryEntry } from '../api';

/** One completed trade, from the profile owner's side: who with, what went each way, and how the partner rated it. */
export function TradeHistoryCard({ trade, onOpenPartner }: { trade: TradeHistoryEntry; onOpenPartner: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('profile');
  const gave = trade.gave.map(i => i.title).join(', ');
  const received = trade.received.map(i => i.title).join(', ');
  const date = formatDate(trade.completedAt);

  // The whole card opens the trade partner's profile.
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={
        trade.rating
          ? t('trade.a11yRated', { name: trade.partner.displayName, date, gave, received, score: trade.rating.score })
          : t('trade.a11y', { name: trade.partner.displayName, date, gave, received })
      } onPress={onOpenPartner}>
      {({ pressed }) => (
        <Card style={{ gap: theme.spacing.sm, opacity: pressed ? 0.85 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Avatar uri={trade.partner.avatarUrl} name={trade.partner.displayName} size="sm" />
            <Text style={{ flex: 1, fontWeight: theme.typography.weights.medium }} numberOfLines={1}>
              {t('trade.with', { name: trade.partner.displayName })}
            </Text>
            <Text variant="caption" color="secondary">
              {date}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            <View style={{ flex: 1, gap: theme.spacing.xxs }}>
              <Text variant="caption" color="secondary">
                {t('trade.gave')}
              </Text>
              <Text>{gave}</Text>
            </View>
            <View style={{ flex: 1, gap: theme.spacing.xxs }}>
              <Text variant="caption" color="secondary">
                {t('trade.received')}
              </Text>
              <Text>{received}</Text>
            </View>
          </View>
          {trade.rating ? (
            <View style={{ gap: theme.spacing.xxs }}>
              <Text variant="caption" color="secondary">
                {t('trade.ratedBy', { name: trade.partner.displayName })}
              </Text>
              <StarRating value={trade.rating.score} />
              {trade.rating.comment ? <Text color="secondary">{t('trade.comment', { text: trade.rating.comment })}</Text> : null}
            </View>
          ) : null}
        </Card>
      )}
    </Pressable>
  );
}
