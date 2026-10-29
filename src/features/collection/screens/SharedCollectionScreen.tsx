import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorCode, apiErrorMessage } from '@shared/api/errors';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useAuthStore } from '@features/auth/store';
import { useSharedCollection } from '../shareApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SharedCollection'>;

/**
 * Where a share link (https://hoardr.app/c/<token>, hoardr://share/<token>)
 * lands: looks the link up, then replaces itself with the collection — your
 * own screen if it's yours, the read-only one otherwise.
 */
export function SharedCollectionScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('collections');
  const myId = useAuthStore(s => s.user?.id);
  const shared = useSharedCollection(route.params.token);
  const data = shared.data;

  useEffect(() => {
    if (!data) return;
    const collectionId = data.collection.id;
    if (data.owner.id === myId) navigation.replace('CollectionDetail', { collectionId });
    else navigation.replace('PublicCollection', { collectionId });
  }, [data, myId, navigation]);

  if (shared.isError) {
    return apiErrorCode(shared.error) === 'not_found' ? (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: theme.colors.background }}>
        <EmptyState title={t('share.brokenTitle')} message={t('share.brokenMessage')} />
      </View>
    ) : (
      <ErrorState message={apiErrorMessage(shared.error)} onRetry={() => void shared.refetch()} />
    );
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}>
      <ActivityIndicator accessibilityLabel={t('share.resolving')} color={theme.colors.brand} />
    </View>
  );
}
