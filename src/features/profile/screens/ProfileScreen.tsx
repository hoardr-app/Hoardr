import React from 'react';
import { Alert, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useOutboxStore } from '@shared/offline/outbox';
import { SyncStatusBanner } from '@shared/offline/SyncStatusBanner';
import { useAuthStore } from '@features/auth/store';

export function ProfileScreen() {
  const theme = useTheme();
  const { t } = useTranslation('profile');
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  const unsynced = useOutboxStore(s => s.ops.length);

  const logOut = () => {
    if (!unsynced) {
      void signOut();
      return;
    }
    // Their data is only on this device until it syncs; signing out drops it.
    Alert.alert(t('unsynced.title'), t('unsynced.body', { count: unsynced }), [
      { text: t('unsynced.stay'), style: 'cancel' },
      { text: t('unsynced.logOutAnyway'), style: 'destructive', onPress: () => void signOut({ discardUnsynced: true }) },
    ]);
  };

  return (
    <View style={{ flex: 1, padding: theme.spacing.xl, gap: theme.spacing.md, backgroundColor: theme.colors.background }}>
      <Text variant="heading">{user?.displayName}</Text>
      <Text color="secondary">{user?.email}</Text>
      <SyncStatusBanner />
      <View style={{ flex: 1 }} />
      <Button label={t('logOut')} variant="secondary" onPress={logOut} />
    </View>
  );
}
