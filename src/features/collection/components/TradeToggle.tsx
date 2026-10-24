import React from 'react';
import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useCollection, useUpdateItem, type Item } from '../api';

/**
 * "Open to trade" right on the item, without going through the edit form.
 * A local-first edit like any other (works offline, syncs later). Explains
 * itself when it can't be changed: the collection isn't open for trading, or
 * the item is locked by an accepted trade.
 */
export function TradeToggle({ item, onOpenTrade }: { item: Item; onOpenTrade: (tradeId: string) => void }) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  const collection = useCollection(item.collectionId);
  const update = useUpdateItem(item.id);

  if (collection.data && !collection.data.isTradeable) {
    return (
      <Text variant="caption" color="secondary">
        {t('form.notTradeable')}
      </Text>
    );
  }

  const tradeId = item.activeTradeId ?? null;
  const hint = tradeId ? t('detail.lockedInTrade') : t('form.openToTradeHint');
  return (
    <Card style={{ gap: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md }}>
        <View style={{ flex: 1, gap: theme.spacing.xxs }}>
          <Text>{t('openToTrade')}</Text>
          <Text variant="caption" color="secondary">
            {hint}
          </Text>
        </View>
        <Switch
          accessibilityLabel={t('openToTrade')}
          accessibilityHint={hint}
          value={item.isOpenToTrade}
          disabled={!!tradeId || update.isPending}
          onValueChange={isOpenToTrade => update.mutate({ isOpenToTrade })}
          trackColor={{ true: theme.colors.brand, false: theme.colors.border }}
        />
      </View>
      {tradeId ? <Button label={t('detail.openTrade')} variant="secondary" onPress={() => onOpenTrade(tradeId)} /> : null}
      {update.isError ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {apiErrorMessage(update.error)}
        </Text>
      ) : null}
    </Card>
  );
}
