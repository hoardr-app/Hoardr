import React from 'react';
import { View } from 'react-native';
import { i18n } from '@shared/i18n';
import { Badge, type BadgeTone } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { Collection } from '../api';

type Settings = Partial<Pick<Collection, 'visibility' | 'isTradeable' | 'itemKind'>>;

type BadgeSpec = { label: string; tone: BadgeTone };

/** The settings worth calling out, as badge labels (also used in accessibility labels). */
export function collectionBadges(collection: Settings): BadgeSpec[] {
  const badges: (BadgeSpec | null)[] = [
    collection.visibility === 'private' ? { label: i18n.t('collections:badges.private'), tone: 'neutral' as const } : null,
    collection.itemKind === 'digital' ? { label: i18n.t('collections:badges.digital'), tone: 'brand' as const } : null,
    collection.isTradeable ? { label: i18n.t('collections:badges.tradeable'), tone: 'success' as const } : null,
  ];
  return badges.filter((b): b is BadgeSpec => b !== null);
}

export function CollectionBadges({ collection }: { collection: Settings }) {
  const theme = useTheme();
  const badges = collectionBadges(collection);
  if (!badges.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
      {badges.map(b => (
        <Badge key={b.label} label={b.label} tone={b.tone} />
      ))}
    </View>
  );
}
