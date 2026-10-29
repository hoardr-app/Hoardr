import React from 'react';
import { Alert, Share, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { apiErrorCode } from '@shared/api/errors';
import { useIsOnline } from '@shared/offline/network';
import type { Collection } from '../api';
import { useCreateShareLink, useRevokeShareLink, type ShareLink } from '../shareApi';

/**
 * On your own public collection: share a link to it (the system share sheet),
 * share it again, or stop sharing. Private collections can't be shared, so
 * nothing shows for them.
 */
export function ShareCollectionCard({ collection }: { collection: Collection }) {
  const theme = useTheme();
  const { t } = useTranslation(['collections', 'common']);
  const online = useIsOnline();
  const create = useCreateShareLink(collection.id);
  const revoke = useRevokeShareLink(collection.id);

  if (collection.visibility !== 'public') return null;
  const link = collection.shareLink ?? null;

  const openShareSheet = (shareLink: ShareLink) =>
    void Share.share({ message: t('share.message', { name: collection.name, url: shareLink.url }), url: shareLink.url }).catch(() => undefined);

  const share = () => {
    if (link) {
      openShareSheet(link);
      return;
    }
    create.mutate(undefined, {
      onSuccess: openShareSheet,
      // Created offline and not on the server yet: nothing to link to.
      onError: error => Alert.alert(apiErrorCode(error) === 'not_found' ? t('share.notSynced') : t('share.failed')),
    });
  };

  const stop = () =>
    Alert.alert(t('share.stopTitle', { name: collection.name }), t('share.stopBody'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('share.stop'), style: 'destructive', onPress: () => revoke.mutate(undefined, { onError: () => Alert.alert(t('share.failed')) }) },
    ]);

  return (
    <Card style={{ gap: theme.spacing.sm }}>
      <Text style={{ fontWeight: theme.typography.weights.bold }} accessibilityRole="header">
        {t('share.heading')}
      </Text>
      <Text variant="caption" color="secondary">
        {link ? t('share.active') : t('share.hint')}
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <Button label={link ? t('share.shareAgain') : t('share.button')} disabled={!online} loading={create.isPending} onPress={share} />
        </View>
        {link ? (
          <View style={{ flex: 1 }}>
            <Button label={t('share.stop')} variant="secondary" disabled={!online} loading={revoke.isPending} onPress={stop} />
          </View>
        ) : null}
      </View>
      {!online ? (
        <Text variant="caption" color="secondary">
          {t('share.offline')}
        </Text>
      ) : null}
    </Card>
  );
}
