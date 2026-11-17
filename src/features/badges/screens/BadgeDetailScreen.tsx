import React from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, ProgressBar, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatDate } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useAuthStore } from '@features/auth/store';
import { isEarned, useUserBadges } from '../api';
import { BadgeIcon } from '../components/BadgeIcon';
import { useBadgeText } from '../components/BadgeTile';

type Props = NativeStackScreenProps<RootStackParamList, 'BadgeDetail'>;

/** One badge: how it's earned, and when it was — or, on your own, how far along you are. */
export function BadgeDetailScreen({ route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('badges');
  const text = useBadgeText();
  const myId = useAuthStore(s => s.user?.id) ?? '';
  // Links (hoardr://badges/:id, a badge notification) are about your own badges.
  const userId = route.params.userId ?? myId;
  const badges = useUserBadges(userId);
  const userBadge = badges.data?.find(b => b.badge.id === route.params.badgeId);

  if (badges.isError && !badges.data) {
    return <ErrorState message={apiErrorMessage(badges.error)} onRetry={() => void badges.refetch()} />;
  }
  if (badges.isPending) {
    return (
      <View style={{ alignItems: 'center', padding: theme.spacing.xl, gap: theme.spacing.md }} accessibilityLabel={t('loading')}>
        <Skeleton width={96} height={96} radius={48} />
        <Skeleton width="50%" height={24} />
      </View>
    );
  }
  if (!userBadge) return <EmptyState title={t('notFound')} />;

  const { badge, progress, earnedAt } = userBadge;
  const earned = isEarned(userBadge);
  return (
    <ScrollView style={{ backgroundColor: theme.colors.background }} contentContainerStyle={{ alignItems: 'center', padding: theme.spacing.xl, gap: theme.spacing.md }}>
      <BadgeIcon category={badge.category} earned={earned} size="lg" />
      <Text variant="heading" accessibilityRole="header" style={{ textAlign: 'center' }}>
        {text.name(badge)}
      </Text>
      <Text variant="caption" color="secondary">
        {t(`categories.${badge.category}`)}
      </Text>
      <Text style={{ textAlign: 'center' }}>{text.description(badge)}</Text>
      {earned && earnedAt ? (
        <Text color="success" style={{ fontWeight: theme.typography.weights.bold }}>
          {t('earnedOn', { date: formatDate(earnedAt) })}
        </Text>
      ) : (
        <Text color="secondary">{t('notEarned')}</Text>
      )}
      {!earned && progress !== null && badge.target > 1 ? (
        <View style={{ alignSelf: 'stretch', gap: theme.spacing.xs }}>
          <ProgressBar progress={progress / badge.target} accessibilityLabel={t('progressA11y', { progress, target: badge.target })} />
          <Text variant="caption" color="secondary" style={{ textAlign: 'center' }}>
            {t('progress', { progress, target: badge.target })}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
