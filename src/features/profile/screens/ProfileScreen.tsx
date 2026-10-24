import React from 'react';
import { Alert, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useOutboxStore } from '@shared/offline/outbox';
import { SyncStatusBanner } from '@shared/offline/SyncStatusBanner';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useAuthStore } from '@features/auth/store';
import { useMe } from '../api';
import { ProfileView } from '../components/ProfileView';

/** The Profile tab: your own profile as others see it, plus account actions. */
export function ProfileScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation(['profile', 'safety']);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const userId = useAuthStore(s => s.user?.id);
  const signOut = useAuthStore(s => s.signOut);
  const unsynced = useOutboxStore(s => s.ops.length);
  useMe(); // keeps the session's name/avatar current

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

  if (!userId) return null;

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: theme.colors.background }}>
      <ProfileView
        userId={userId}
        action={
          <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <Button label={t('header.editProfile')} variant="secondary" onPress={() => navigation.navigate('EditProfile')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('header.findCollectors')} variant="secondary" onPress={() => navigation.navigate('UserSearch')} />
            </View>
          </View>
        }
        footer={
          <View style={{ gap: theme.spacing.md }}>
            <Button label={t('safety:block.listEntry')} variant="secondary" onPress={() => navigation.navigate('BlockedUsers')} />
            <Button label={t('logOut')} variant="secondary" onPress={logOut} />
          </View>
        }>
        <SyncStatusBanner />
      </ProfileView>
    </View>
  );
}
