import React from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { isEarned, useUserBadges, type UserBadge } from '../api';
import { BadgeTile } from '../components/BadgeTile';

type Props = NativeStackScreenProps<RootStackParamList, 'Badges'>;

/** Every badge: what's earned, and (on your own) what's still to earn, with progress. */
export function BadgesScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['badges', 'common']);
  const { userId } = route.params;
  const badges = useUserBadges(userId);

  if (badges.isError && !badges.data) {
    return <ErrorState message={apiErrorMessage(badges.error)} onRetry={() => void badges.refetch()} />;
  }
  const offlineAndEmpty = badges.isPending && badges.fetchStatus === 'paused';
  const all = badges.data ?? [];
  const sections = [
    { key: 'earned', title: t('earnedSection'), data: all.filter(isEarned) },
    { key: 'locked', title: t('lockedSection'), data: all.filter(b => !isEarned(b)) },
  ].filter(s => s.data.length);

  const grid = (list: UserBadge[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
      {list.map(b => (
        <BadgeTile key={b.badge.id} userBadge={b} width={104} onPress={() => navigation.push('BadgeDetail', { badgeId: b.badge.id, userId })} />
      ))}
    </View>
  );

  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      refreshControl={<RefreshControl refreshing={badges.isRefetching} onRefresh={() => void badges.refetch()} />}>
      {offlineAndEmpty ? (
        <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
      ) : badges.isPending ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing.lg }} accessibilityLabel={t('loading')}>
          {[0, 1, 2].map(i => (
            <Skeleton key={i} width={48} height={48} radius={24} />
          ))}
        </View>
      ) : sections.length ? (
        sections.map(section => (
          <View key={section.key} style={{ gap: theme.spacing.sm }}>
            <Text variant="title" accessibilityRole="header">
              {section.title}
            </Text>
            {grid(section.data)}
          </View>
        ))
      ) : (
        <EmptyState title={t('noneEarned')} />
      )}
    </ScrollView>
  );
}
