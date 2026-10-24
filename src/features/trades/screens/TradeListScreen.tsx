import React from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Card, EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useMyTradeableItems } from '../api';
import { TradeItemRow } from '../components/TradeItemRow';

type Props = NativeStackScreenProps<RootStackParamList, 'TradeList'>;

/** Everything the user has open to trade, across collections. */
export function TradeListScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['trades', 'common']);
  const items = useMyTradeableItems();

  if (items.isError && !items.data) {
    return <ErrorState message={apiErrorMessage(items.error)} onRetry={() => void items.refetch()} />;
  }
  const offlineAndEmpty = items.isPending && items.fetchStatus === 'paused';

  return (
    <FlatList
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
      data={items.data ?? []}
      keyExtractor={item => item.id}
      ListHeaderComponent={
        <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.sm }}>
          <Text color="secondary">{t('tradeList.intro')}</Text>
          {items.isPending && !offlineAndEmpty ? (
            <View style={{ gap: theme.spacing.sm }} accessibilityLabel={t('tradeList.loading')}>
              <Skeleton height={56} />
              <Skeleton height={56} />
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        offlineAndEmpty ? (
          <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
        ) : items.isPending ? undefined : (
          <EmptyState
            title={t('tradeList.emptyTitle')}
            message={t('tradeList.emptyMessage')}
            actionLabel={t('tradeList.emptyAction')}
            onAction={() => navigation.navigate('Main', { screen: 'Collection' })}
          />
        )
      }
      renderItem={({ item }) => (
        <Card style={{ paddingVertical: theme.spacing.sm }}>
          <TradeItemRow item={item} showInTrade onPress={() => navigation.push('ItemDetail', { itemId: item.id })} />
        </Card>
      )}
      refreshControl={<RefreshControl refreshing={items.isRefetching} onRefresh={() => void items.refetch()} />}
    />
  );
}
