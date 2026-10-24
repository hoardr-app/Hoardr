import React from 'react';
import { View } from 'react-native';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { ItemTag, TagCategory } from '../tagsApi';

/** "Rarity    Holo Rare" rows for the item's tags, in category order. */
export function ItemTagRows({ categories, tags }: { categories: TagCategory[]; tags: ItemTag[] }) {
  const theme = useTheme();
  const rows = categories.flatMap(category => {
    const value = category.values.find(v => v.id === tags.find(t => t.categoryId === category.id)?.valueId);
    return value ? [{ category: category.name, value: value.label }] : [];
  });
  if (!rows.length) return null;
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {rows.map(row => (
        <View key={row.category} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.md }}>
          <Text variant="caption" color="secondary">
            {row.category}
          </Text>
          <Text style={{ fontWeight: theme.typography.weights.medium }}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}
