import React, { useLayoutEffect } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatCurrency, formatDate } from '@shared/utils/format';
import { i18n } from '@shared/i18n';
import { useIsOnline } from '@shared/offline/network';
import { useOutboxStore } from '@shared/offline/outbox';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollection, useDeleteItem, useDeletePhoto, useItem, type ItemPhoto } from '../api';
import { conditionLabel } from '../conditionGrades';
import { isUnsynced } from '../sync';
import { useTagCategories, type ItemTag } from '../tagsApi';
import { ItemTagRows } from '../components/ItemTagRows';
import { TradeToggle } from '../components/TradeToggle';

type Props = NativeStackScreenProps<RootStackParamList, 'ItemDetail'>;

const PHOTO_SIZE = 220;

function isNotFound(error: unknown) {
  return (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';
}

/**
 * Photos go straight to object storage and aren't queued offline yet (that
 * needs a file-system library to keep the image somewhere the OS won't clean
 * up). Returns why photos can't be changed right now, or null if they can.
 */
function usePhotoBlocker(itemId: string): string | null {
  const online = useIsOnline();
  useOutboxStore(s => s.ops); // re-render when sync state changes
  if (!online) return i18n.t('items:photos.blockedOffline');
  if (isUnsynced(itemId)) return i18n.t('items:photos.blockedUnsynced');
  return null;
}

function PhotoStrip({ itemId, photos, onAddPhoto }: { itemId: string; photos: ItemPhoto[]; onAddPhoto: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation(['items', 'common']);
  const deletePhoto = useDeletePhoto(itemId);
  const blocker = usePhotoBlocker(itemId);
  const explainBlocker = () => Alert.alert(t('photos.blockedTitle'), blocker ?? '');

  const confirmDelete = (photo: ItemPhoto) =>
    blocker ? explainBlocker() : Alert.alert(t('photos.removeTitle'), t('photos.removeBody'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('photos.remove'), style: 'destructive', onPress: () => deletePhoto.mutate(photo.id) },
    ]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg }}>
      {photos.map((photo, index) => (
        <Pressable
          key={photo.id}
          onLongPress={() => confirmDelete(photo)}
          accessibilityRole="image"
          accessibilityLabel={t(photo.moderationStatus === 'pending' ? 'photos.photoPendingA11y' : 'photos.photoA11y', {
            position: index + 1,
            count: photos.length,
          })}
          accessibilityHint={t('photos.removeHint')}
          accessibilityActions={[{ name: 'delete', label: t('photos.removePhoto') }]}
          onAccessibilityAction={e => e.nativeEvent.actionName === 'delete' && confirmDelete(photo)}>
          <Image
            source={{ uri: photo.url }}
            style={{ width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: theme.radii.lg, backgroundColor: theme.colors.border }}
          />
          {photo.moderationStatus !== 'approved' ? (
            <Badge
              label={photo.moderationStatus === 'pending' ? t('photos.pendingReview') : t('photos.rejected')}
              tone={photo.moderationStatus === 'pending' ? 'warning' : 'danger'}
              style={{ position: 'absolute', top: theme.spacing.sm, left: theme.spacing.sm, backgroundColor: theme.colors.surface }}
            />
          ) : null}
        </Pressable>
      ))}
      <Pressable
        onPress={blocker ? explainBlocker : onAddPhoto}
        accessibilityRole="button"
        accessibilityLabel={t('photos.addPhoto')}
        accessibilityHint={blocker ?? undefined}
        style={({ pressed }) => ({
          width: photos.length ? PHOTO_SIZE / 2 : PHOTO_SIZE,
          height: PHOTO_SIZE,
          borderRadius: theme.radii.lg,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: theme.colors.textSecondary,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: blocker ? 0.5 : pressed ? 0.7 : 1,
        })}>
        <Text variant="heading" color="secondary">
          +
        </Text>
        <Text variant="caption" color="secondary">
          {t('photos.addPhoto')}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function TagRows({ collectionId, tags }: { collectionId: string; tags: ItemTag[] }) {
  const categories = useTagCategories(collectionId);
  return <ItemTagRows categories={categories.data ?? []} tags={tags} />;
}

function CollectionLink({ collectionId, onPress }: { collectionId: string; onPress: () => void }) {
  const { t } = useTranslation(['items', 'common']);
  const collection = useCollection(collectionId);
  if (!collection.data) return null;
  const { name } = collection.data;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t('detail.inCollectionA11y', { name })} onPress={onPress} hitSlop={8}>
      <Text color="brand">{t('detail.inCollection', { name })}</Text>
    </Pressable>
  );
}

/**
 * "Share this find" — opens the post composer linked to this item. Only for
 * public collections (others couldn't see the item) and once the item has
 * reached the server.
 */
function ShareFindButton({ itemId, collectionId, onPress }: { itemId: string; collectionId: string; onPress: () => void }) {
  const { t } = useTranslation('feed');
  const collection = useCollection(collectionId);
  useOutboxStore(s => s.ops); // re-render as things sync
  if (collection.data?.visibility !== 'public' || isUnsynced(itemId) || isUnsynced(collectionId)) return null;
  return <Button label={t('composer.shareFind')} variant="secondary" onPress={onPress} />;
}

export function ItemDetailScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['items', 'common']);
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
              accessibilityLabel={t('detail.editItem')}
              hitSlop={theme.spacing.md}
              onPress={() => navigation.navigate('ItemForm', { itemId })}>
              <Text color="brand" style={{ fontWeight: theme.typography.weights.bold }}>
                {t('common:actions.edit')}
              </Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, item.data, itemId, theme, t]);

  if (item.isError) {
    return isNotFound(item.error) ? (
      <ErrorState message={t('detail.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(item.error)} onRetry={() => void item.refetch()} />
    );
  }

  if (!item.data) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }} accessibilityLabel={t('detail.loading')}>
        <Skeleton height={PHOTO_SIZE} radius={theme.radii.lg} />
        <Skeleton width="60%" height={24} />
        <Skeleton width="30%" />
      </View>
    );
  }

  const data = item.data;

  const confirmDelete = () =>
    Alert.alert(t('detail.deleteTitle'), t('detail.deleteBody', { title: data.title }), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('common:actions.delete'),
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
            {data.conditionGrade ? <Badge label={conditionLabel(data.conditionGrade)} tone="brand" /> : null}
            {data.isOpenToTrade ? <Badge label={t('openToTrade')} tone="success" /> : null}
            {data.activeTradeId ? <Badge label={t('detail.inTrade')} tone="warning" /> : null}
          </View>
        </View>

        <TradeToggle item={data} onOpenTrade={tradeId => navigation.navigate('TradeDetail', { tradeId })} />

        <Card style={{ gap: theme.spacing.md }}>
          <TagRows collectionId={data.collectionId} tags={data.tags ?? []} />
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              {t('detail.estimatedValue')}
            </Text>
            <Text variant="title">{data.estimatedValue != null ? formatCurrency(data.estimatedValue) : t('detail.notSet')}</Text>
          </View>
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              {t('detail.notes')}
            </Text>
            <Text color={data.notes ? 'primary' : 'secondary'}>{data.notes || t('detail.noNotes')}</Text>
          </View>
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              {t('detail.added')}
            </Text>
            <Text>{formatDate(data.createdAt)}</Text>
          </View>
        </Card>

        <ShareFindButton itemId={itemId} collectionId={data.collectionId} onPress={() => navigation.navigate('PostComposer', { itemId })} />
        {deleteItem.isError ? <Text color="danger">{apiErrorMessage(deleteItem.error)}</Text> : null}
        {data.activeTradeId ? (
          <Text variant="caption" color="secondary">
            {t('detail.deleteLocked')}
          </Text>
        ) : null}
        <Button
          label={t('detail.deleteItem')}
          variant="danger"
          loading={deleteItem.isPending}
          disabled={!!data.activeTradeId}
          onPress={confirmDelete}
        />
      </View>
    </ScrollView>
  );
}
