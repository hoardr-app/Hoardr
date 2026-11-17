import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { isEarned, useUserBadges } from '../api';
import { BadgeTile } from './BadgeTile';

/** The Badges section of a profile: what they've earned, and a way to see them all. */
export function ProfileBadges({ userId, isMe }: { userId: string; isMe: boolean }) {
  const theme = useTheme();
  const { t } = useTranslation('badges');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const badges = useUserBadges(userId);

  // Nothing to show about badges if they couldn't be loaded; the rest of the profile still works.
  if (badges.isError && !badges.data) return null;
  const all = badges.data ?? [];
  const earned = all.filter(isEarned);

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="title" accessibilityRole="header">
          {t('section')}
        </Text>
        {isMe && all.length ? (
          <Text variant="caption" color="secondary">
            {t('earnedCount', { earned: earned.length, total: all.length })}
          </Text>
        ) : null}
      </View>
      {badges.isPending ? (
        <View style={{ flexDirection: 'row', gap: theme.spacing.md }} accessibilityLabel={t('loading')}>
          {[0, 1, 2].map(i => (
            <Skeleton key={i} width={48} height={48} radius={24} />
          ))}
        </View>
      ) : earned.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.xs }}>
          {earned.map(b => (
            <BadgeTile
              key={b.badge.id}
              userBadge={b}
              width={84}
              onPress={() => navigation.push('BadgeDetail', { badgeId: b.badge.id, userId })}
            />
          ))}
        </ScrollView>
      ) : (
        <Text color="secondary">{isMe ? t('noneEarnedMine') : t('noneEarned')}</Text>
      )}
      {/* Others' lists only hold what they've earned — the row above already shows it all. */}
      {isMe && all.length ? (
        <Button
          label={t('seeAll')}
          accessibilityLabel={t('seeAllA11y', { count: earned.length })}
          variant="secondary"
          onPress={() => navigation.push('Badges', { userId })}
        />
      ) : null}
    </View>
  );
}
