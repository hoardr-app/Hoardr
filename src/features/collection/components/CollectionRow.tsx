import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatCurrency } from '@shared/utils/format';
import type { Collection } from '../api';
import { Thumbnail } from './Thumbnail';
import { CollectionBadges, collectionBadges } from './CollectionBadges';

/** A collection in a list: cover, name, size/value, setting badges. Used for your own and others' (profiles). */
export function CollectionRow({ collection, onPress }: { collection: Collection; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const summary = [
    t('list.itemCount', { count: collection.itemCount }),
    collection.totalEstimatedValue > 0 ? formatCurrency(collection.totalEstimatedValue) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const spokenSummary = [summary, ...collectionBadges(collection).map(b => b.label)].join(', ');

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('list.rowLabel', { name: collection.name, summary: spokenSummary })} onPress={onPress}>
      {({ pressed }) => (
        <Card style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center', opacity: pressed ? 0.85 : 1 }}>
          <Thumbnail uri={collection.coverPhotoUrl} label={collection.name} size={72} />
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            <Text variant="title" numberOfLines={2}>
              {collection.name}
            </Text>
            <Text color="secondary">{summary}</Text>
            <CollectionBadges collection={collection} />
          </View>
          <Text variant="title" color="secondary" accessibilityElementsHidden importantForAccessibility="no">
            ›
          </Text>
        </Card>
      )}
    </Pressable>
  );
}
