import React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Card, ErrorState, Skeleton, StarRating, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatDate } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useTrade, type Trade, type TradeItem } from '../api';
import { TradeStatusBadge } from '../components/TradeStatusBadge';
import { TradeTerms, type TradeSide } from '../components/TradeTerms';

type Props = NativeStackScreenProps<RootStackParamList, 'TradeDetail'>;

const isNotFound = (error: unknown) => (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';

function PartnerHeader({ trade, onOpen }: { trade: Trade; onOpen: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const { partner } = trade;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('detail.openPartner', { name: partner.displayName })}
      onPress={onOpen}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, opacity: pressed ? 0.85 : 1 })}>
      <Avatar uri={partner.avatarUrl} name={partner.displayName} />
      <View style={{ flex: 1, gap: theme.spacing.xxs }}>
        <Text variant="title" numberOfLines={1}>
          {t('detail.with', { name: partner.displayName })}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <StarRating value={partner.ratingAverage} count={partner.ratingCount} />
          <Text variant="caption" color="secondary">
            {t('detail.trades', { count: partner.completedTradeCount })}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function TradeSkeleton({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.lg }} accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Skeleton width={40} height={40} radius={20} />
        <Skeleton width="50%" />
      </View>
      <Card style={{ gap: theme.spacing.md }}>
        <Skeleton width="30%" height={20} />
        <Skeleton width="90%" height={48} />
        <Skeleton width="30%" height={20} />
        <Skeleton width="90%" height={48} />
      </Card>
    </View>
  );
}

/**
 * One trade: who with, where it stands and its current terms. (Read-only for
 * now — the version history and the accept / counter / decline / confirm
 * actions come with the rest of the trade flow.)
 */
export function TradeDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('trades');
  const { tradeId } = route.params;
  const trade = useTrade(tradeId);

  if (trade.isError && !trade.data) {
    return isNotFound(trade.error) ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(trade.error)} onRetry={() => void trade.refetch()} />
    );
  }

  const data = trade.data;
  const current = data?.versions[data.versions.length - 1];
  // Items only exist as live items while the trade is open (completing it removes what each side gave).
  const openItem =
    data && (data.status === 'proposed' || data.status === 'accepted')
      ? (item: TradeItem, side: TradeSide) =>
          side === 'give' ? navigation.push('ItemDetail', { itemId: item.id }) : navigation.push('PublicItem', { itemId: item.id })
      : undefined;

  return (
    <ScrollView
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      refreshControl={<RefreshControl refreshing={trade.isRefetching} onRefresh={() => void trade.refetch()} />}>
      {!data || !current ? (
        <TradeSkeleton label={t('detail.loading')} />
      ) : (
        <>
          <PartnerHeader trade={data} onOpen={() => navigation.push('UserProfile', { userId: data.partner.id })} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
            <TradeStatusBadge trade={data} />
            {data.expiresAt ? (
              <Text variant="caption" color="secondary">
                {t('detail.expires', { date: formatDate(data.expiresAt) })}
              </Text>
            ) : null}
          </View>
          {current.message ? (
            <View style={{ gap: theme.spacing.xxs }}>
              <Text variant="caption" color="secondary">
                {current.by === 'you' ? t('detail.messageByYou') : t('detail.messageBy', { name: data.partner.displayName })}
              </Text>
              <Text>{current.message}</Text>
            </View>
          ) : null}
          <TradeTerms
            youGive={data.youGive}
            youGet={data.youGet}
            partnerName={data.partner.displayName}
            showProblems={data.status === 'proposed'}
            onPressItem={openItem}
          />
        </>
      )}
    </ScrollView>
  );
}
