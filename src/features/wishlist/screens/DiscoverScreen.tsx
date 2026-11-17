import React, { useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, SectionList, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button, Card, Chip, EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import type { DiscoverSegment, MainTabParamList } from '@app/navigation/MainTabNavigator';
import { PRIORITIES, useDeleteWant, useMatches, useWishlist, type WishlistEntry } from '../api';
import { MatchCard } from '../components/MatchCard';
import { GroupsSegment } from '@features/groups/components/GroupsSegment';
import { WantRow } from '../components/WantRow';

const SECTION_TITLE_KEYS = { high: 'priority.sectionHigh', normal: 'priority.sectionNormal', low: 'priority.sectionLow' } as const;

function WantsSkeleton() {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={t('list.loading')}>
      {[0, 1, 2].map(i => (
        <Card key={i} style={{ gap: theme.spacing.sm }}>
          <Skeleton width="70%" height={18} />
          <Skeleton width="35%" height={14} />
        </Card>
      ))}
    </View>
  );
}

/** Your wishlist, grouped by priority. */
function WantsList({ header }: { header: React.ReactElement }) {
  const theme = useTheme();
  const { t } = useTranslation(['wishlist', 'common']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const online = useIsOnline();
  const wishlist = useWishlist();
  const deleteWant = useDeleteWant();

  if (wishlist.isError && !wishlist.data) {
    return <ErrorState message={apiErrorMessage(wishlist.error)} onRetry={() => void wishlist.refetch()} />;
  }
  // Never loaded on this device, and no connection to load it with.
  const offlineAndEmpty = wishlist.isPending && wishlist.fetchStatus === 'paused';
  const wants = wishlist.data ?? [];
  const sections = PRIORITIES.map(priority => ({ priority, data: wants.filter(w => w.priority === priority) })).filter(s => s.data.length);

  const addWant = () => navigation.navigate('WantForm');
  const confirmRemove = (entry: WishlistEntry) => {
    if (!online) {
      Alert.alert(t('list.offline'));
      return;
    }
    Alert.alert(t('list.removeTitle', { title: entry.title }), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('list.remove'),
        style: 'destructive',
        onPress: () => deleteWant.mutate(entry, { onError: () => Alert.alert(t('list.removeFailed')) }),
      },
    ]);
  };

  return (
    <SectionList
      sections={sections}
      keyExtractor={w => w.id}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={{ gap: theme.spacing.md }}>
          {header}
          {wants.length ? <Button label={t('list.add')} onPress={addWant} disabled={!online} /> : null}
          {!online ? (
            <Text variant="caption" color="secondary">
              {t('list.offline')}
            </Text>
          ) : null}
          {wishlist.isPending && !offlineAndEmpty ? <WantsSkeleton /> : null}
        </View>
      }
      ListEmptyComponent={
        offlineAndEmpty ? (
          <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
        ) : wishlist.isPending ? undefined : (
          <EmptyState title={t('list.emptyTitle')} message={t('list.emptyMessage')} actionLabel={online ? t('list.emptyAction') : undefined} onAction={addWant} />
        )
      }
      renderSectionHeader={({ section }) => (
        <Text variant="title" accessibilityRole="header" style={{ marginTop: theme.spacing.sm }}>
          {t(SECTION_TITLE_KEYS[section.priority])}
        </Text>
      )}
      renderItem={({ item }) => (
        <WantRow entry={item} variant="mine" onPress={() => navigation.navigate('WantForm', { entryId: item.id })} onRemove={() => confirmRemove(item)} />
      )}
      refreshControl={<RefreshControl refreshing={wishlist.isRefetching} onRefresh={() => void wishlist.refetch()} />}
    />
  );
}

function MatchesSkeleton() {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={t('matches.loading')}>
      {[0, 1].map(i => (
        <Card key={i} style={{ gap: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            <Skeleton width={40} height={40} radius={20} />
            <Skeleton width="40%" height={18} />
          </View>
          <Skeleton height={48} />
        </Card>
      ))}
    </View>
  );
}

/** Suggested direct trades — collectors who have what you want and/or want what you have. */
function MatchesList({ header }: { header: React.ReactElement }) {
  const theme = useTheme();
  const { t } = useTranslation(['wishlist', 'common', 'trades']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const matches = useMatches();

  if (matches.isError && !matches.data) {
    return <ErrorState message={apiErrorMessage(matches.error)} onRetry={() => void matches.refetch()} />;
  }
  const offlineAndEmpty = matches.isPending && matches.fetchStatus === 'paused';

  return (
    <FlatList
      data={matches.data ?? []}
      keyExtractor={m => m.user.id}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      ListHeaderComponent={
        <View style={{ gap: theme.spacing.md }}>
          {header}
          <Button label={t('matches.tradeList')} variant="secondary" onPress={() => navigation.navigate('TradeList')} />
          {matches.isPending && !offlineAndEmpty ? <MatchesSkeleton /> : null}
        </View>
      }
      ListEmptyComponent={
        offlineAndEmpty ? (
          <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
        ) : matches.isPending ? undefined : (
          <EmptyState
            title={t('matches.emptyTitle')}
            message={t('matches.emptyMessage')}
            actionLabel={t('matches.emptyAction')}
            onAction={() => navigation.navigate('WantForm')}
          />
        )
      }
      renderItem={({ item: match }) => (
        <MatchCard
          match={match}
          onOpenProfile={() => navigation.navigate('UserProfile', { userId: match.user.id })}
          onOpenItem={(item, mine) => navigation.navigate(mine ? 'ItemDetail' : 'PublicItem', { itemId: item.id })}
          footer={
            <Button
              label={t('trades:propose.button')}
              accessibilityLabel={t('trades:propose.a11y', { name: match.user.displayName })}
              onPress={() =>
                navigation.navigate('TradeComposer', {
                  partnerId: match.user.id,
                  // What matched, pre-selected: their items you want, your items they want.
                  youGet: match.theyHave.map(m => m.item.id),
                  youGive: match.youHave.map(m => m.item.id),
                })
              }
            />
          }
        />
      )}
      refreshControl={<RefreshControl refreshing={matches.isRefetching} onRefresh={() => void matches.refetch()} />}
    />
  );
}

/** The Discover tab: suggested trade matches, your wishlist, and groups. */
export function DiscoverScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('wishlist');
  const route = useRoute<RouteProp<MainTabParamList, 'Discover'>>();
  const linkedSegment = route.params?.segment;
  const [segment, setSegment] = useState<DiscoverSegment>(linkedSegment ?? 'matches');

  // A link (hoardr://matches, hoardr://wishlist) picks the segment, also when the tab is already open.
  useEffect(() => {
    if (linkedSegment) setSegment(linkedSegment);
  }, [linkedSegment]);

  const header = (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="heading" accessibilityRole="header">
        {t('discover.title')}
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.xs }} accessibilityRole="radiogroup" accessibilityLabel={t('discover.segmentLabel')}>
        <Chip label={t('discover.matches')} selected={segment === 'matches'} onPress={() => setSegment('matches')} />
        <Chip label={t('discover.wants')} selected={segment === 'wants'} onPress={() => setSegment('wants')} />
        <Chip label={t('discover.groups')} selected={segment === 'groups'} onPress={() => setSegment('groups')} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: theme.colors.background }}>
      {segment === 'wants' ? (
        <WantsList header={header} />
      ) : segment === 'groups' ? (
        <GroupsSegment header={header} />
      ) : (
        <MatchesList header={header} />
      )}
    </View>
  );
}
