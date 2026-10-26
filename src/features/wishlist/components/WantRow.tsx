import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { WishlistEntry } from '../api';

type Props = {
  entry: WishlistEntry;
  /**
   * mine: your wishlist — matchCount is how many items others have up for trade.
   * theirs: someone else's — matchCount is how many of YOUR items match.
   */
  variant: 'mine' | 'theirs';
  onPress?: () => void;
  /** Long-press / screen-reader action (your own wishlist). */
  onRemove?: () => void;
};

/** One want: what it is, its priority and notes, and how many trade matches it has. */
export function WantRow({ entry, variant, onPress, onRemove }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  const priority = t(`priority.${entry.priority}`);
  const matches =
    variant === 'mine'
      ? entry.matchCount > 0
        ? t('list.matches', { count: entry.matchCount })
        : t('list.noMatches')
      : entry.matchCount > 0
        ? t('profile.youHave', { count: entry.matchCount })
        : null;

  const content = (
    <Card style={{ gap: theme.spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
        <Text style={{ flex: 1, fontWeight: theme.typography.weights.bold }} numberOfLines={2}>
          {entry.title}
        </Text>
        {variant === 'theirs' ? <Badge label={priority} tone={entry.priority === 'high' ? 'brand' : 'neutral'} /> : null}
      </View>
      {entry.notes ? (
        <Text variant="caption" color="secondary" numberOfLines={2}>
          {entry.notes}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.xs }}>
        {entry.catalogItemId ? <Badge label={t('list.fromCatalog')} /> : null}
        {matches && entry.matchCount > 0 ? <Badge label={matches} tone="success" /> : null}
        {matches && entry.matchCount === 0 ? (
          <Text variant="caption" color="secondary">
            {matches}
          </Text>
        ) : null}
      </View>
    </Card>
  );

  const label = t('list.rowA11y', { title: entry.title, priority, matches: matches ?? '' }).trim();
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={onRemove ? t('list.rowHint') : undefined}
      accessibilityActions={onRemove ? [{ name: 'activate' }, { name: 'remove', label: t('list.remove') }] : undefined}
      onAccessibilityAction={e => {
        if (e.nativeEvent.actionName === 'activate') onPress();
        if (e.nativeEvent.actionName === 'remove') onRemove?.();
      }}
      onPress={onPress}
      onLongPress={onRemove}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      {content}
    </Pressable>
  );
}
