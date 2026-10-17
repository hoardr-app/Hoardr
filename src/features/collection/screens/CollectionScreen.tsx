import React from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { useCollections, useItems, type Item } from '../api';

export function CollectionScreen() {
  const theme = useTheme();
  const collections = useCollections();
  const primaryCollectionId = collections.data?.[0]?.id;
  const items = useItems(primaryCollectionId);

  if (collections.isPending || (primaryCollectionId && items.isPending)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (collections.isError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl, backgroundColor: theme.colors.background }}>
        <Text color="danger">{apiErrorMessage(collections.error)}</Text>
      </View>
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
      data={items.data ?? []}
      keyExtractor={item => item.id}
      ListEmptyComponent={
        <View style={{ paddingTop: theme.spacing.xxl, alignItems: 'center', gap: theme.spacing.sm }}>
          <Text variant="title">No items yet</Text>
          <Text color="secondary">Scan a barcode or add your first item to start your collection.</Text>
        </View>
      }
      renderItem={({ item }: { item: Item }) => (
        <Card style={{ gap: theme.spacing.xs }}>
          <Text variant="title">{item.title}</Text>
          <Text color="secondary">{item.conditionGrade.replace('_', ' ')}</Text>
          {item.estimatedValue != null ? <Text color="brand">${item.estimatedValue.toFixed(2)}</Text> : null}
          {item.isOpenToTrade ? <Text color="success" variant="caption">Open to trade</Text> : null}
        </Card>
      )}
    />
  );
}
