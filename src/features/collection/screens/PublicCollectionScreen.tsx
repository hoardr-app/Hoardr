import React, { useLayoutEffect, useMemo } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Card, Chip, EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatCurrency } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import type { Item } from '../api';
import { tagLabelsFor } from '../itemView';
import { usePublicCollection, usePublicItems, usePublicTagCategories } from '../publicApi';
import { useCollectionUiStore } from '../store';
import { CollectionBadges } from '../components/CollectionBadges';
import { ItemGridTile, ItemListRow } from '../components/ItemCards';

type Props = NativeStackScreenProps<RootStackParamList, 'PublicCollection'>;

const isNotFound = (error: unknown) => (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';

function chunk<T>(list: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += size) rows.push(list.slice(i, i + size));
  return rows;
}

/** Someone else's public collection: browse only (no editing, no view options). */
export function PublicCollectionScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const { collectionId } = route.params;
  const viewMode = useCollectionUiStore(s => s.viewMode);
  const setViewMode = useCollectionUiStore(s => s.setViewMode);

  const collection = usePublicCollection(collectionId);
  const items = usePublicItems(collectionId);
  const tagCategories = usePublicTagCategories(collectionId);
  const categories = useMemo(() => tagCategories.data ?? [], [tagCategories.data]);
  const isGrid = viewMode === 'grid';
  const rows = useMemo(() => (isGrid ? chunk(items.data ?? [], 2) : (items.data ?? []).map(i => [i])), [items.data, isGrid]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: collection.data?.name ?? '' });
  }, [navigation, collection.data]);

  if (collection.isError || items.isError) {
    const error = collection.error ?? items.error;
    return isNotFound(error) ? (
      <ErrorState message={t('public.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(error)} onRetry={() => void Promise.all([collection.refetch(), items.refetch()])} />
    );
  }

  const openItem = (item: Item) => navigation.push('PublicItem', { itemId: item.id });
  const renderItem = (item: Item) => {
    const props = { item, onPress: () => openItem(item), tagLabels: tagLabelsFor(item, categories) };
    return isGrid ? <ItemGridTile key={item.id} {...props} /> : <ItemListRow key={item.id} {...props} />;
  };

  const summary = collection.data
    ? [
        t('list.itemCount', { count: collection.data.itemCount }),
        collection.data.totalEstimatedValue > 0 ? formatCurrency(collection.data.totalEstimatedValue) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  const header = (
    <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
      {collection.data ? (
        <>
          <Text color="secondary">{summary}</Text>
          <CollectionBadges collection={collection.data} />
        </>
      ) : (
        <Skeleton width="40%" />
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: theme.spacing.xs }} accessibilityRole="radiogroup" accessibilityLabel={t('detail.layout')}>
        <Chip label={t('detail.list')} selected={!isGrid} onPress={() => setViewMode('list')} />
        <Chip label={t('detail.grid')} selected={isGrid} onPress={() => setViewMode('grid')} />
      </View>
    </View>
  );

  return (
    <FlatList
      key={viewMode}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg }}
      data={rows}
      keyExtractor={row => row.map(i => i.id).join('+')}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
      renderItem={({ item: row }) =>
        isGrid ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{row.map(renderItem)}</View> : renderItem(row[0])
      }
      ListEmptyComponent={
        items.isPending ? (
          <View style={{ gap: theme.spacing.md }} accessibilityLabel={t('detail.loadingItems')}>
            {[0, 1, 2].map(i => (
              <Card key={i}>
                <Skeleton height={64} />
              </Card>
            ))}
          </View>
        ) : (
          <EmptyState title={t('detail.emptyTitle')} message={t('public.emptyMessage')} />
        )
      }
      refreshControl={
        <RefreshControl
          refreshing={items.isRefetching}
          onRefresh={() => void Promise.all([collection.refetch(), items.refetch(), tagCategories.refetch()])}
        />
      }
    />
  );
}
