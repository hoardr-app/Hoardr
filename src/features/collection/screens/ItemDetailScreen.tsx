import React, { useLayoutEffect } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatCurrency } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollection, useDeleteItem, useDeletePhoto, useItem, type ItemPhoto } from '../api';
import { conditionLabel } from '../conditionGrades';
import { useTagCategories, type ItemTag } from '../tagsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ItemDetail'>;

const PHOTO_SIZE = 220;

function isNotFound(error: unknown) {
  return (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';
}

function PhotoStrip({ itemId, photos, onAddPhoto }: { itemId: string; photos: ItemPhoto[]; onAddPhoto: () => void }) {
  const theme = useTheme();
  const deletePhoto = useDeletePhoto(itemId);

  const confirmDelete = (photo: ItemPhoto) =>
    Alert.alert('Remove photo?', 'This photo will be deleted from the item.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deletePhoto.mutate(photo.id) },
    ]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg }}>
      {photos.map((photo, index) => (
        <Pressable
          key={photo.id}
          onLongPress={() => confirmDelete(photo)}
          accessibilityRole="image"
          accessibilityLabel={`Photo ${index + 1} of ${photos.length}${photo.moderationStatus === 'pending' ? ', pending review' : ''}`}
          accessibilityHint="Long-press to remove"
          accessibilityActions={[{ name: 'delete', label: 'Remove photo' }]}
          onAccessibilityAction={e => e.nativeEvent.actionName === 'delete' && confirmDelete(photo)}>
          <Image
            source={{ uri: photo.url }}
            style={{ width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: theme.radii.lg, backgroundColor: theme.colors.border }}
          />
          {photo.moderationStatus !== 'approved' ? (
            <Badge
              label={photo.moderationStatus === 'pending' ? 'Pending review' : 'Rejected'}
              tone={photo.moderationStatus === 'pending' ? 'warning' : 'danger'}
              style={{ position: 'absolute', top: theme.spacing.sm, left: theme.spacing.sm, backgroundColor: theme.colors.surface }}
            />
          ) : null}
        </Pressable>
      ))}
      <Pressable
        onPress={onAddPhoto}
        accessibilityRole="button"
        accessibilityLabel="Add photo"
        style={({ pressed }) => ({
          width: photos.length ? PHOTO_SIZE / 2 : PHOTO_SIZE,
          height: PHOTO_SIZE,
          borderRadius: theme.radii.lg,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: theme.colors.textSecondary,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}>
        <Text variant="heading" color="secondary">
          +
        </Text>
        <Text variant="caption" color="secondary">
          Add photo
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function TagRows({ collectionId, tags }: { collectionId: string; tags: ItemTag[] }) {
  const theme = useTheme();
  const categories = useTagCategories(collectionId);
  const rows = (categories.data ?? []).flatMap(category => {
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

function CollectionLink({ collectionId, onPress }: { collectionId: string; onPress: () => void }) {
  const collection = useCollection(collectionId);
  if (!collection.data) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`In collection ${collection.data.name}`} onPress={onPress} hitSlop={8}>
      <Text color="brand">In {collection.data.name}</Text>
    </Pressable>
  );
}

export function ItemDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { itemId } = route.params;
  const item = useItem(itemId);
  const deleteItem = useDeleteItem(itemId);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: item.data?.title ?? '',
      headerRight: item.data
        ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit item"
              hitSlop={theme.spacing.md}
              onPress={() => navigation.navigate('ItemForm', { itemId })}>
              <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
                Edit
              </Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, item.data, itemId, theme]);

  if (item.isError) {
    return isNotFound(item.error) ? (
      <ErrorState message="This item no longer exists." />
    ) : (
      <ErrorState message={apiErrorMessage(item.error)} onRetry={() => void item.refetch()} />
    );
  }

  if (!item.data) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }} accessibilityLabel="Loading item">
        <Skeleton height={PHOTO_SIZE} radius={theme.radii.lg} />
        <Skeleton width="60%" height={24} />
        <Skeleton width="30%" />
      </View>
    );
  }

  const data = item.data;

  const confirmDelete = () =>
    Alert.alert('Delete item?', `"${data.title}" and its photos will be removed from your collection.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteItem.mutate(undefined, { onSuccess: () => navigation.goBack() }),
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ paddingVertical: theme.spacing.lg, gap: theme.spacing.lg }}>
      <PhotoStrip itemId={itemId} photos={data.photos ?? []} onAddPhoto={() => navigation.navigate('PhotoCapture', { itemId })} />

      <View style={{ paddingHorizontal: theme.spacing.lg, gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="heading" accessibilityRole="header">
            {data.title}
          </Text>
          <CollectionLink collectionId={data.collectionId} onPress={() => navigation.popTo('CollectionDetail', { collectionId: data.collectionId })} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
            <Badge label={conditionLabel(data.conditionGrade)} tone="brand" />
            {data.isOpenToTrade ? <Badge label="Open to trade" tone="success" /> : null}
          </View>
        </View>

        <Card style={{ gap: theme.spacing.md }}>
          <TagRows collectionId={data.collectionId} tags={data.tags ?? []} />
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              Estimated value
            </Text>
            <Text variant="title">{data.estimatedValue != null ? formatCurrency(data.estimatedValue) : 'Not set'}</Text>
          </View>
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              Notes
            </Text>
            <Text color={data.notes ? 'primary' : 'secondary'}>{data.notes || 'No notes yet.'}</Text>
          </View>
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              Added
            </Text>
            <Text>{new Date(data.createdAt).toLocaleDateString()}</Text>
          </View>
        </Card>

        {deleteItem.isError ? <Text color="danger">{apiErrorMessage(deleteItem.error)}</Text> : null}
        <Button label="Delete item" variant="danger" loading={deleteItem.isPending} onPress={confirmDelete} />
      </View>
    </ScrollView>
  );
}
