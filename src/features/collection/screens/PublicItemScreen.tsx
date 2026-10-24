import React, { useLayoutEffect } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Button, Card, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { formatCurrency, formatDate } from '@shared/utils/format';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { WantThisButton } from '@features/wishlist/components/WantThisButton';
import { conditionLabel } from '../conditionGrades';
import { usePublicCollection, usePublicItem, usePublicTagCategories } from '../publicApi';
import { ItemTagRows } from '../components/ItemTagRows';

type Props = NativeStackScreenProps<RootStackParamList, 'PublicItem'>;

const PHOTO_SIZE = 220;

const isNotFound = (error: unknown) => (error as { error?: { code?: string } } | null)?.error?.code === 'not_found';

/** An item in someone else's public collection: view only. The API only returns approved photos. */
export function PublicItemScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['items', 'common', 'trades', 'safety']);
  const { itemId } = route.params;
  const item = usePublicItem(itemId);
  const collectionId = item.data?.collectionId;
  const collection = usePublicCollection(collectionId);
  const categories = usePublicTagCategories(collectionId);

  useLayoutEffect(() => {
    navigation.setOptions({ title: item.data?.title ?? '' });
  }, [navigation, item.data]);

  if (item.isError) {
    return isNotFound(item.error) ? (
      <ErrorState message={t('public.notFound')} />
    ) : (
      <ErrorState message={apiErrorMessage(item.error)} onRetry={() => void item.refetch()} />
    );
  }

  if (!item.data) {
    return (
      <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }} accessibilityLabel={t('detail.loading')}>
        <Skeleton height={PHOTO_SIZE} radius={theme.radii.lg} />
        <Skeleton width="60%" height={24} />
      </View>
    );
  }

  const data = item.data;
  const photos = data.photos ?? [];

  return (
    <ScrollView contentContainerStyle={{ paddingVertical: theme.spacing.lg, gap: theme.spacing.lg }}>
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg }}>
          {photos.map((photo, index) => (
            <Image
              key={photo.id}
              source={{ uri: photo.url }}
              accessibilityLabel={t('photos.photoA11y', { position: index + 1, count: photos.length })}
              style={{ width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: theme.radii.lg, backgroundColor: theme.colors.border }}
            />
          ))}
        </ScrollView>
      ) : null}

      <View style={{ paddingHorizontal: theme.spacing.lg, gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="heading" accessibilityRole="header">
            {data.title}
          </Text>
          {collection.data ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('detail.inCollectionA11y', { name: collection.data.name })}
              hitSlop={8}
              onPress={() => navigation.push('PublicCollection', { collectionId: data.collectionId })}>
              <Text color="brand">{t('detail.inCollection', { name: collection.data.name })}</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
            {data.conditionGrade ? <Badge label={conditionLabel(data.conditionGrade)} tone="brand" /> : null}
            {data.isOpenToTrade ? <Badge label={t('openToTrade')} tone="success" /> : null}
          </View>
          {data.isOpenToTrade && collection.data ? (
            <Button
              label={t('trades:propose.forThis')}
              onPress={() => navigation.navigate('TradeComposer', { partnerId: collection.data!.userId, youGet: [data.id] })}
            />
          ) : null}
          <WantThisButton title={data.title} catalogItemId={data.catalogItemId} />
        </View>

        <Card style={{ gap: theme.spacing.md }}>
          <ItemTagRows categories={categories.data ?? []} tags={data.tags ?? []} />
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              {t('detail.estimatedValue')}
            </Text>
            <Text variant="title">{data.estimatedValue != null ? formatCurrency(data.estimatedValue) : t('detail.notSet')}</Text>
          </View>
          {data.notes ? (
            <View style={{ gap: theme.spacing.xxs }}>
              <Text variant="caption" color="secondary">
                {t('detail.notes')}
              </Text>
              <Text>{data.notes}</Text>
            </View>
          ) : null}
          <View style={{ gap: theme.spacing.xxs }}>
            <Text variant="caption" color="secondary">
              {t('detail.added')}
            </Text>
            <Text>{formatDate(data.createdAt)}</Text>
          </View>
        </Card>
        <Button
          label={t('safety:menu.reportItem')}
          variant="secondary"
          onPress={() =>
            navigation.navigate('Report', { targetType: 'item', targetId: data.id, subject: t('safety:subject.item', { title: data.title }) })
          }
        />
      </View>
    </ScrollView>
  );
}
