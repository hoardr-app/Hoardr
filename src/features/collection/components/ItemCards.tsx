import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { i18n } from '@shared/i18n';
import { Badge, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { formatCurrency } from '@shared/utils/format';
import type { Item } from '../api';
import { conditionLabel } from '../conditionGrades';
import { Thumbnail } from './Thumbnail';

type Props = {
  item: Item;
  onPress: () => void;
  /** The item's tag values in category order, e.g. ["Charizard", "EX"]. */
  tagLabels?: string[];
};

function a11yLabel(item: Item, tagLabels: string[]) {
  return [
    item.title,
    ...tagLabels,
    conditionLabel(item.conditionGrade),
    item.estimatedValue != null ? i18n.t('items:card.worthAbout', { value: formatCurrency(item.estimatedValue) }) : null,
    item.isOpenToTrade ? i18n.t('items:card.openToTrade') : null,
  ]
    .filter(Boolean)
    .join(', ');
}

export function ItemListRow({ item, onPress, tagLabels = [] }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11yLabel(item, tagLabels)} onPress={onPress}>
      {({ pressed }) => (
        <Card style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center', opacity: pressed ? 0.85 : 1 }}>
          <Thumbnail uri={item.photos?.[0]?.url} label={item.title} size={64} />
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            <Text variant="body" style={{ fontWeight: theme.typography.weights.bold }} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
              {tagLabels.map(label => (
                <Badge key={label} label={label} tone="brand" />
              ))}
              {item.conditionGrade ? <Badge label={conditionLabel(item.conditionGrade)} /> : null}
              {item.isOpenToTrade ? <Badge label={t('openToTrade')} tone="success" /> : null}
            </View>
          </View>
          {item.estimatedValue != null ? <Text color="brand">{formatCurrency(item.estimatedValue)}</Text> : null}
        </Card>
      )}
    </Pressable>
  );
}

export function ItemGridTile({ item, onPress, tagLabels = [] }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('items');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11yLabel(item, tagLabels)} onPress={onPress} style={{ width: '48%' }}>
      {({ pressed }) => (
        <Card style={{ padding: theme.spacing.sm, gap: theme.spacing.xs, opacity: pressed ? 0.85 : 1 }}>
          <Thumbnail uri={item.photos?.[0]?.url} label={item.title} size="100%" />
          <Text variant="caption" style={{ fontWeight: theme.typography.weights.bold }} numberOfLines={2}>
            {item.title}
          </Text>
          {tagLabels.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
              {tagLabels.map(label => (
                <Badge key={label} label={label} tone="brand" />
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="caption" color="secondary">
              {conditionLabel(item.conditionGrade)}
            </Text>
            {item.isOpenToTrade ? (
              <Text variant="caption" color="success">
                {t('card.trade')}
              </Text>
            ) : null}
          </View>
        </Card>
      )}
    </Pressable>
  );
}
