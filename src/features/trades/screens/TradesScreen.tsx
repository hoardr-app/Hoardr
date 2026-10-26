import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Card, Chip, InfiniteList, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useTradeActionCount, useTrades, type TradeBox } from '../api';
import { TradeRow } from '../components/TradeRow';

function TradesSkeleton({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={label}>
      {[0, 1].map(i => (
        <Card key={i} style={{ gap: theme.spacing.sm }}>
          <Skeleton width="50%" />
          <Skeleton width="90%" />
        </Card>
      ))}
    </View>
  );
}

/**
 * The Trades tab: the three boxes the API keeps every trade in exactly one of
 * — waiting on you, waiting on the other side, and closed.
 */
export function TradesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('trades');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [box, setBox] = useState<TradeBox>('action');
  const trades = useTrades(box);
  const actionCount = useTradeActionCount().data ?? 0;

  const empty = {
    action: { title: t('tab.emptyActionTitle'), message: t('tab.emptyActionMessage') },
    waiting: {
      title: t('tab.emptyWaitingTitle'),
      message: t('tab.emptyWaitingMessage'),
      actionLabel: t('tab.findMatches'),
      onAction: () => navigation.navigate('Main', { screen: 'Discover', params: { segment: 'matches' } }),
    },
    closed: { title: t('tab.emptyClosedTitle'), message: t('tab.emptyClosedMessage') },
  }[box];

  const header = (
    <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
      <Text variant="heading" accessibilityRole="header">
        {t('tab.title')}
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.xs }} accessibilityRole="radiogroup" accessibilityLabel={t('tab.segmentLabel')}>
        <Chip label={actionCount > 0 ? t('tab.actionCount', { count: actionCount }) : t('tab.action')} selected={box === 'action'} onPress={() => setBox('action')} />
        <Chip label={t('tab.waiting')} selected={box === 'waiting'} onPress={() => setBox('waiting')} />
        <Chip label={t('tab.closed')} selected={box === 'closed'} onPress={() => setBox('closed')} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: theme.colors.background }}>
      <InfiniteList
        // A fresh list per box, so scroll position and "load more" don't carry over.
        key={box}
        query={trades}
        contentContainerStyle={{ padding: theme.spacing.lg }}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
        renderItem={({ item }) => <TradeRow trade={item} onPress={() => navigation.navigate('TradeDetail', { tradeId: item.id })} />}
        skeleton={<TradesSkeleton label={t('tab.loading')} />}
        empty={empty}
      />
    </View>
  );
}
