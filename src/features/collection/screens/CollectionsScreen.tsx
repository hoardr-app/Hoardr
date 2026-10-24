import React from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button, Card, EmptyState, ErrorState, Skeleton, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorMessage } from '@shared/api/errors';
import { SyncStatusBanner } from '@shared/offline/SyncStatusBanner';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useCollections } from '../api';
import { CollectionRow } from '../components/CollectionRow';

function LoadingSkeleton() {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={t('list.loading')}>
      {[0, 1].map(i => (
        <Card key={i} style={{ flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' }}>
          <Skeleton width={72} height={72} radius={theme.radii.md} />
          <View style={{ flex: 1, gap: theme.spacing.sm }}>
            <Skeleton width="60%" height={20} />
            <Skeleton width="30%" height={14} />
          </View>
        </Card>
      ))}
    </View>
  );
}

/** Collection tab home: the user's collections. Step one of the main flow. */
export function CollectionsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['collections', 'common']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const collections = useCollections();

  if (collections.isError) {
    return <ErrorState message={apiErrorMessage(collections.error)} onRetry={() => void collections.refetch()} />;
  }
  // Never loaded on this device, and no connection to load it with.
  const offlineAndEmpty = collections.isPending && collections.fetchStatus === 'paused';

  const newCollection = () => navigation.navigate('CollectionForm');
  const hasCollections = (collections.data?.length ?? 0) > 0;

  return (
    <FlatList
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, paddingTop: insets.top + theme.spacing.lg, gap: theme.spacing.md }}
      data={collections.data ?? []}
      keyExtractor={c => c.id}
      ListHeaderComponent={
        <View style={{ gap: theme.spacing.lg, marginBottom: theme.spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md }}>
            <Text variant="heading" accessibilityRole="header">
              {t('list.heading')}
            </Text>
            {hasCollections ? <Button label={t('list.newCollection')} variant="secondary" onPress={newCollection} /> : null}
          </View>
          <SyncStatusBanner />
          {collections.isPending && !offlineAndEmpty ? <LoadingSkeleton /> : null}
        </View>
      }
      ListEmptyComponent={
        offlineAndEmpty ? (
          <EmptyState title={t('common:offline.notLoadedTitle')} message={t('common:offline.notLoadedBody')} />
        ) : collections.isPending ? undefined : (
          <EmptyState
            title={t('list.emptyTitle')}
            message={t('list.emptyMessage')}
            actionLabel={t('list.emptyAction')}
            onAction={newCollection}
          />
        )
      }
      refreshControl={<RefreshControl refreshing={collections.isRefetching} onRefresh={() => void collections.refetch()} />}
      renderItem={({ item }) => (
        <CollectionRow collection={item} onPress={() => navigation.navigate('CollectionDetail', { collectionId: item.id })} />
      )}
    />
  );
}
