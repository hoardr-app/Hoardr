import React from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, ErrorState, Skeleton, StarRating, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import { formatDate } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { tradeErrorCode, useAcceptTrade, useDeclineTrade, useTrade, useWithdrawTrade, type Trade, type TradeItem } from '../api';
import { tradeSituation } from '../status';
import { CompletedSection, HandoverSection } from '../components/TradeProgress';
import { TradeStatusBadge } from '../components/TradeStatusBadge';
import { TradeTerms, type TradeSide } from '../components/TradeTerms';
import { VersionHistory } from '../components/VersionHistory';

type Props = NativeStackScreenProps<RootStackParamList, 'TradeDetail'>;

const isNotFound = (error: unknown) => tradeErrorCode(error) === 'not_found';
const titles = (items: TradeItem[]) => items.map(i => i.title).join(', ');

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
 * What the user can do with the offer right now — exactly the server's
 * allowedActions. Accepting restates the terms first and names the version
 * that was on screen, so the terms can't change under the user's thumb.
 */
function OfferActions({ trade, onCounter }: { trade: Trade; onCounter: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['trades', 'common']);
  const online = useIsOnline();
  const accept = useAcceptTrade(trade.id, trade.currentVersionId);
  const decline = useDeclineTrade(trade.id);
  const withdraw = useWithdrawTrade(trade.id);
  const allowed = trade.allowedActions;
  const name = trade.partner.displayName;
  const busy = accept.isPending || decline.isPending || withdraw.isPending;

  const guard = (action: () => void) => () => (online ? action() : Alert.alert(t('actions.offline')));
  const confirmAccept = guard(() =>
    Alert.alert(t('actions.acceptTitle'), t('actions.acceptBody', { give: titles(trade.youGive), get: titles(trade.youGet) }), [
      { text: t('actions.keep'), style: 'cancel' },
      { text: t('actions.accept'), onPress: () => accept.mutate() },
    ]),
  );
  const confirmDecline = guard(() =>
    Alert.alert(t('actions.declineTitle'), t('actions.declineBody', { name }), [
      { text: t('actions.keep'), style: 'cancel' },
      { text: t('actions.decline'), style: 'destructive', onPress: () => decline.mutate() },
    ]),
  );
  const confirmWithdraw = guard(() =>
    Alert.alert(t('actions.withdrawTitle'), t('actions.withdrawBody', { name }), [
      { text: t('actions.keep'), style: 'cancel' },
      { text: t('actions.withdraw'), style: 'destructive', onPress: () => withdraw.mutate() },
    ]),
  );

  const error = accept.error ?? decline.error ?? withdraw.error;
  const code = tradeErrorCode(error);
  const message =
    code === 'offer_changed' ? t('actions.offerChanged') : code === 'item_unavailable' ? t('actions.itemUnavailable') : error ? apiErrorMessage(error) : null;

  if (!allowed.some(a => a === 'accept' || a === 'counter' || a === 'decline' || a === 'withdraw')) {
    return null;
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {message ? (
        <Text color="danger" accessibilityRole="alert">
          {message}
        </Text>
      ) : null}
      {allowed.includes('accept') ? <Button label={t('actions.accept')} loading={accept.isPending} disabled={busy} onPress={confirmAccept} /> : null}
      {allowed.includes('counter') ? <Button label={t('actions.counter')} variant="secondary" disabled={busy} onPress={onCounter} /> : null}
      {allowed.includes('decline') ? (
        <Button label={t('actions.decline')} variant="danger" loading={decline.isPending} disabled={busy} onPress={confirmDecline} />
      ) : null}
      {allowed.includes('withdraw') ? (
        <Button label={t('actions.withdraw')} variant="danger" loading={withdraw.isPending} disabled={busy} onPress={confirmWithdraw} />
      ) : null}
    </View>
  );
}

/**
 * One trade, from offer to ratings: who with, where it stands and what
 * happens next, the current terms, what you can do now (answer the offer;
 * once accepted, confirm receipt with a photo or call it off; once complete,
 * add what you received and rate), and how the terms got here.
 */
export function TradeDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['trades', 'safety']);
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
  const open = data?.status === 'proposed' || data?.status === 'accepted';
  // Items only exist as live items while the trade is open (completing it removes what each side gave).
  const openItem = open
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
          <View style={{ gap: theme.spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
              <TradeStatusBadge trade={data} />
              {data.expiresAt ? (
                <Text variant="caption" color="secondary">
                  {t('detail.expires', { date: formatDate(data.expiresAt) })}
                </Text>
              ) : null}
            </View>
            <Text accessibilityRole="summary">{tradeSituation(data)}</Text>
          </View>
          {current.message && data.status === 'proposed' ? (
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
          <OfferActions trade={data} onCounter={() => navigation.navigate('TradeComposer', { tradeId: data.id })} />
          {data.status === 'accepted' ? (
            <HandoverSection trade={data} onConfirm={() => navigation.navigate('TradeProofCapture', { tradeId: data.id })} />
          ) : null}
          {data.status === 'completed' ? (
            <CompletedSection
              trade={data}
              onAddItem={(collectionId, item) =>
                navigation.navigate('ItemForm', {
                  collectionId,
                  prefill: { title: item.title, conditionGrade: item.conditionGrade, estimatedValue: item.estimatedValue },
                })
              }
              onNewCollection={() => navigation.navigate('CollectionForm')}
              onRate={() => navigation.navigate('RateTrade', { tradeId: data.id })}
            />
          ) : null}
          <VersionHistory versions={data.versions} partnerName={data.partner.displayName} open={open} />
          <Button
            label={t('safety:menu.reportTrade')}
            variant="secondary"
            onPress={() =>
              navigation.navigate('Report', {
                targetType: 'trade',
                targetId: data.id,
                subject: t('safety:subject.trade', { name: data.partner.displayName }),
                user: { id: data.partner.id, name: data.partner.displayName },
              })
            }
          />
        </>
      )}
    </ScrollView>
  );
}
