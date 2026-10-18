import React, { useLayoutEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Chip, EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollection, useItems, type Item } from '../api';
import { applyView, sanitizeViewOptions, tagLabelsFor } from '../itemView';
import { useCollectionUiStore, useViewOptions } from '../store';
import { useTagCategories } from '../tagsApi';
import { CollectionStatsCard } from '../components/CollectionStatsCard';
import { ItemGridTile, ItemListRow } from '../components/ItemCards';
import { ViewOptionsSheet, type ViewOptionsSection } from '../components/ViewOptionsSheet';
import { ViewToolbar } from '../components/ViewToolbar';

type Props = NativeStackScreenProps<RootStackParamList, 'CollectionDetail'>;

function isNotFound(error: unknown) {
  return (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';
}

function LoadingSkeleton() {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel="Loading items">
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
              accessibilityLabel="Edit collection"
              hitSlop={theme.spacing.md}
              onPress={() => navigation.navigate('CollectionForm', { collectionId })}>
              <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
                Edit
              </Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, collection.data, collectionId, theme]);

  if (collection.isError || items.isError) {
    const error = collection.error ?? items.error;
    return isNotFound(error) ? (
      <ErrorState message="This collection no longer exists." />
    ) : (
      <ErrorState message={apiErrorMessage(error)} onRetry={() => void Promise.all([collection.refetch(), items.refetch()])} />
    );
  }

  const openItem = (item: Item) => navigation.navigate('ItemDetail', { itemId: item.id });
  const manageTags = () => navigation.navigate('TagCategories', { collectionId });
  const hasItems = (items.data?.length ?? 0) > 0;

  const renderItem = (item: Item) => {
    const props = { item, onPress: () => openItem(item), tagLabels: tagLabelsFor(item, categories) };
    return isGrid ? <ItemGridTile key={item.id} {...props} /> : <ItemListRow key={item.id} {...props} />;
  };

  const header = (
    <View style={{ gap: theme.spacing.lg, marginBottom: theme.spacing.md }}>
      <CollectionStatsCard collectionId={collectionId} />
      <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <Button label="Scan barcode" onPress={() => navigation.navigate('BarcodeScanner', { collectionId })} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Add manually" variant="secondary" onPress={() => navigation.navigate('ItemForm', { collectionId })} />
        </View>
      </View>
      <ViewToolbar options={options} categories={categories} onOpen={setSheetSection} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Chip label="Manage tags" accessibilityRole="button" onPress={manageTags} />
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs }} accessibilityRole="radiogroup" accessibilityLabel="Layout">
          <Chip label="List" selected={!isGrid} onPress={() => setViewMode('list')} />
          <Chip label="Grid" selected={isGrid} onPress={() => setViewMode('grid')} />
        </View>
      </View>
      {items.isPending ? <LoadingSkeleton /> : null}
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
          items.isPending ? undefined : hasItems ? (
            <EmptyState title="Nothing matches" message="No items match the current filters." actionLabel="Clear filters" onAction={() => setViewOptions(collectionId, { ...options, filters: {} })} />
          ) : (
            <EmptyState title="No items yet" message="Scan a barcode or add your first item to this collection." />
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
