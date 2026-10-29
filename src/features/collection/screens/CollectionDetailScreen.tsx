import React, { useLayoutEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Card, Chip, EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { SyncStatusBanner } from '@shared/offline/SyncStatusBanner';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollection, useItems, type Item } from '../api';
import { applyView, sanitizeViewOptions, tagLabelsFor } from '../itemView';
import { useCollectionUiStore, useViewOptions } from '../store';
import { useTagCategories } from '../tagsApi';
import { CollectionStatsCard } from '../components/CollectionStatsCard';
import { ShareCollectionCard } from '../components/ShareCollectionCard';
import { CollectionBadges } from '../components/CollectionBadges';
import { ItemGridTile, ItemListRow } from '../components/ItemCards';
import { ViewOptionsSheet, type ViewOptionsSection } from '../components/ViewOptionsSheet';
import { ViewToolbar } from '../components/ViewToolbar';

type Props = NativeStackScreenProps<RootStackParamList, 'CollectionDetail'>;

function isNotFound(error: unknown) {
  return (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';
}

function LoadingSkeleton() {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={t('detail.loadingItems')}>
      {[0, 1, 2].map(i => (
        <Card key={i} style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
          <Skeleton width={64} height={64} radius={theme.radii.md} />
          <View style={{ flex: 1, gap: theme.spacing.sm }}>
            <Skeleton width="70%" />
            <Skeleton width="35%" height={12} />
          </View>
        </Card>
      ))}
    </View>
  );
}

function chunk<T>(list: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += size) rows.push(list.slice(i, i + size));
  return rows;
}

/** One collection's items. Step two of the main flow: add items to it. */
export function CollectionDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const { collectionId } = route.params;
  const viewMode = useCollectionUiStore(s => s.viewMode);
  const setViewMode = useCollectionUiStore(s => s.setViewMode);
  const setViewOptions = useCollectionUiStore(s => s.setViewOptions);
  const storedOptions = useViewOptions(collectionId);
  const [sheetSection, setSheetSection] = useState<ViewOptionsSection | null>(null);

  const collection = useCollection(collectionId);
  const items = useItems(collectionId);
  const tagCategories = useTagCategories(collectionId);
  const categories = useMemo(() => tagCategories.data ?? [], [tagCategories.data]);
  const options = useMemo(() => sanitizeViewOptions(storedOptions, categories), [storedOptions, categories]);

  const isGrid = viewMode === 'grid';
  const sections = useMemo(() => {
    const grouped = applyView(items.data ?? [], categories, options);
    // SectionList has no numColumns, so a grid section's rows are pairs of items.
    return grouped.map(s => ({ ...s, data: isGrid ? chunk(s.data, 2) : s.data.map(item => [item]) }));
  }, [items.data, categories, options, isGrid]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: collection.data?.name ?? '',
      headerRight: collection.data
        ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('detail.editCollection')}
              hitSlop={theme.spacing.md}
              onPress={() => navigation.navigate('CollectionForm', { collectionId })}>
              <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
                {t('common:actions.edit')}
              </Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, collection.data, collectionId, theme, t]);

  if (collection.isError || items.isError) {
    const error = collection.error ?? items.error;
    return isNotFound(error) ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(error)} onRetry={() => void Promise.all([collection.refetch(), items.refetch()])} />
    );
  }

  const openItem = (item: Item) => navigation.navigate('ItemDetail', { itemId: item.id });
  const manageTags = () => navigation.navigate('TagCategories', { collectionId });
  const hasItems = (items.data?.length ?? 0) > 0;
  const offlineAndEmpty = items.isPending && items.fetchStatus === 'paused';

  const renderItem = (item: Item) => {
    const props = { item, onPress: () => openItem(item), tagLabels: tagLabelsFor(item, categories) };
    return isGrid ? <ItemGridTile key={item.id} {...props} /> : <ItemListRow key={item.id} {...props} />;
  };

  const header = (
    <View style={{ gap: theme.spacing.lg, marginBottom: theme.spacing.md }}>
      <SyncStatusBanner />
      {collection.data ? <CollectionBadges collection={collection.data} /> : null}
      <CollectionStatsCard collectionId={collectionId} />
      {collection.data ? <ShareCollectionCard collection={collection.data} /> : null}
      <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <Button label={t('detail.scanBarcode')} onPress={() => navigation.navigate('BarcodeScanner', { collectionId })} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('detail.addManually')} variant="secondary" onPress={() => navigation.navigate('ItemForm', { collectionId })} />
        </View>
      </View>
      <ViewToolbar options={options} categories={categories} onOpen={setSheetSection} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Chip label={t('detail.manageTags')} accessibilityRole="button" onPress={manageTags} />
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs }} accessibilityRole="radiogroup" accessibilityLabel={t('detail.layout')}>
          <Chip label={t('detail.list')} selected={!isGrid} onPress={() => setViewMode('list')} />
          <Chip label={t('detail.grid')} selected={isGrid} onPress={() => setViewMode('grid')} />
        </View>
      </View>
      {items.isPending && !offlineAndEmpty ? <LoadingSkeleton /> : null}
    </View>
  );

  return (
    <>
      <SectionList
        key={viewMode}
        style={{ backgroundColor: theme.colors.background }}
        contentContainerStyle={{ padding: theme.spacing.lg }}
        sections={sections}
        keyExtractor={row => row.map(i => i.id).join('+')}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
        renderSectionHeader={({ section }) =>
          section.title ? (
            <View
              style={{ paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.sm, flexDirection: 'row', justifyContent: 'space-between' }}
              accessibilityRole="header">
              <Text variant="title">{section.title}</Text>
              <Text color="secondary">{section.data.flat().length}</Text>
            </View>
          ) : null
        }
        renderItem={({ item: row }) =>
          isGrid ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{row.map(renderItem)}</View> : renderItem(row[0])
        }
        ListEmptyComponent={
          offlineAndEmpty ? (
            <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
          ) : items.isPending ? undefined : hasItems ? (
            <EmptyState
              title={t('detail.noMatchesTitle')}
              message={t('detail.noMatchesMessage')}
              actionLabel={t('detail.clearFilters')}
              onAction={() => setViewOptions(collectionId, { ...options, filters: {} })}
            />
          ) : (
            <EmptyState title={t('detail.emptyTitle')} message={t('detail.emptyMessage')} />
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={items.isRefetching}
            onRefresh={() => void Promise.all([collection.refetch(), items.refetch(), tagCategories.refetch()])}
          />
        }
      />
      <ViewOptionsSheet
        section={sheetSection}
        onClose={() => setSheetSection(null)}
        categories={categories}
        options={options}
        onChange={next => setViewOptions(collectionId, next)}
        onManageTags={manageTags}
      />
    </>
  );
}
