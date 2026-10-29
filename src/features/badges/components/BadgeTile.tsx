import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { isEarned, type Badge, type UserBadge } from '../api';
import { BadgeIcon } from './BadgeIcon';

type KnownBadgeId = keyof typeof import('../strings.en').badgesEn.names;

/** The translated name and description, or the server's English for badges this app version doesn't know. */
export function useBadgeText() {
  const { t, i18n } = useTranslation('badges');
  const known = (id: string): id is KnownBadgeId => i18n.exists(`badges:names.${id}`);
  return {
    name: (badge: Pick<Badge, 'id' | 'name'>) => (known(badge.id) ? t(`names.${badge.id}`) : badge.name),
    description: (badge: Pick<Badge, 'id' | 'description'>) => (known(badge.id) ? t(`descriptions.${badge.id}`) : badge.description),
  };
}

/** One badge in a grid or row: medallion and name; your unearned ones show progress. */
export function BadgeTile({ userBadge, onPress, width = 96 }: { userBadge: UserBadge; onPress: () => void; width?: number }) {
  const theme = useTheme();
  const { t } = useTranslation('badges');
  const text = useBadgeText();
  const { badge, progress } = userBadge;
  const earned = isEarned(userBadge);
  const name = text.name(badge);
  const label = earned
    ? t('tileEarned', { name })
    : progress !== null && badge.target > 1
      ? t('tileLocked', { name, progress, target: badge.target })
      : t('tileLockedNoProgress', { name });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width, alignItems: 'center', gap: theme.spacing.xs, paddingVertical: theme.spacing.sm, opacity: pressed ? 0.7 : 1 })}>
      <BadgeIcon category={badge.category} earned={earned} />
      <Text variant="caption" numberOfLines={2} style={{ textAlign: 'center' }} color={earned ? 'primary' : 'secondary'}>
        {name}
      </Text>
      {!earned && progress !== null && badge.target > 1 ? (
        <View>
          <Text variant="caption" color="secondary">
            {t('progress', { progress, target: badge.target })}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
