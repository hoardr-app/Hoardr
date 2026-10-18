import React from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useIsOnline } from './network';
import { dismissRejected, flushOutbox, useOutboxStore } from './outbox';

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}>
      <Text color="brand" variant="caption" style={{ fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Tells the user where their writes stand: saved on the device but not yet
 * synced (offline / retrying / syncing), or refused by the server. Renders
 * nothing when everything is in sync.
 */
export function SyncStatusBanner() {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const online = useIsOnline();
  const { ops, rejected, status } = useOutboxStore();

  if (rejected.length) {
    const showDetails = () =>
      Alert.alert(
        t('offline.rejectedTitle', { count: rejected.length }),
        rejected.map(r => t('offline.rejectedLine', { description: r.op.description, message: r.message })).join('\n'),
        [{ text: t('actions.dismiss'), onPress: dismissRejected }, { text: t('actions.ok') }],
      );
    return (
      <Card accessibilityRole="alert" style={{ borderColor: theme.colors.danger, gap: theme.spacing.xs }}>
        <Text color="danger" style={{ fontWeight: theme.typography.weights.bold }}>
          {t('offline.rejectedTitle', { count: rejected.length })}
        </Text>
        <Text variant="caption" color="secondary">
          {t('offline.rejectedBody', { count: rejected.length })}
        </Text>
        <View style={{ flexDirection: 'row', gap: theme.spacing.lg }}>
          <Action label={t('actions.details')} onPress={showDetails} />
          <Action label={t('actions.dismiss')} onPress={dismissRejected} />
        </View>
      </Card>
    );
  }

  if (!online) {
    return (
      <Card accessibilityLiveRegion="polite" style={{ gap: theme.spacing.xxs }}>
        <Text style={{ fontWeight: theme.typography.weights.bold }}>{t('offline.offlineTitle')}</Text>
        <Text variant="caption" color="secondary">
          {ops.length ? t('offline.offlinePending', { count: ops.length }) : t('offline.offlineIdle')}
        </Text>
      </Card>
    );
  }

  if (!ops.length) return null;

  if (status === 'retrying') {
    return (
      <Card accessibilityLiveRegion="polite" style={{ borderColor: theme.colors.warning, gap: theme.spacing.xs }}>
        <Text style={{ fontWeight: theme.typography.weights.bold }}>{t('offline.retryingTitle')}</Text>
        <Text variant="caption" color="secondary">
          {t('offline.retryingBody', { count: ops.length })}
        </Text>
        <Action label={t('offline.retryNow')} onPress={() => void flushOutbox()} />
      </Card>
    );
  }

  return (
    <Card accessibilityLiveRegion="polite">
      <Text variant="caption" color="secondary">
        {t('offline.syncing', { count: ops.length })}
      </Text>
    </Card>
  );
}
