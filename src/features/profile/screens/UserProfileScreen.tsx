import React, { useLayoutEffect } from 'react';
import { Alert, Pressable, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Button, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useBlockActions } from '@features/safety/useBlockActions';
import { useUserProfile } from '../api';
import { FollowButton } from '../components/FollowButton';
import { ProfileView } from '../components/ProfileView';

type Props = NativeStackScreenProps<RootStackParamList, 'UserProfile'>;

/** Another collector's profile (or your own, reached from a list/post — then with "Edit profile"). */
export function UserProfileScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['profile', 'trades', 'safety', 'common']);
  const { userId } = route.params;
  const profile = useUserProfile(userId);
  const data = profile.data;
  const { confirmBlock, unblock, isPending } = useBlockActions();

  useLayoutEffect(() => {
    const other = data && !data.isMe ? data : null;
    navigation.setOptions({
      title: data?.displayName ?? '',
      // Someone else's profile: report them, or block them.
      headerRight: other
        ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('safety:menu.more')}
              hitSlop={theme.spacing.md}
              onPress={() => {
                const user = { id: other.id, name: other.displayName };
                const report = () => navigation.navigate('Report', { targetType: 'user', targetId: other.id, subject: other.displayName, user });
                Alert.alert(other.displayName, undefined, [
                  { text: t('safety:menu.reportUser', { name: other.displayName }), onPress: report },
                  ...(other.isBlocked ? [] : [{ text: t('safety:block.block', { name: other.displayName }), style: 'destructive' as const, onPress: () => confirmBlock(user) }]),
                  { text: t('common:actions.cancel'), style: 'cancel' as const },
                ]);
              }}>
              <Text variant="title" color="secondary">
                ⋯
              </Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, data, t, theme, confirmBlock]);

  let action: React.ReactNode = null;
  if (data?.isMe) {
    action = <Button label={t('header.editProfile')} variant="secondary" onPress={() => navigation.navigate('EditProfile')} />;
  } else if (data?.isBlocked) {
    action = (
      <View style={{ gap: theme.spacing.sm }}>
        <Text color="secondary" style={{ textAlign: 'center' }}>
          {t('safety:block.blocked', { name: data.displayName })}
        </Text>
        <Button
          label={t('safety:block.unblock')}
          accessibilityLabel={t('safety:block.unblockA11y', { name: data.displayName })}
          variant="secondary"
          loading={isPending}
          onPress={() => unblock(data.id)}
        />
      </View>
    );
  } else if (data) {
    action = (
      <View style={{ gap: theme.spacing.sm }}>
        <FollowButton userId={data.id} name={data.displayName} isFollowing={data.isFollowing} />
        <Button
          label={t('trades:propose.button')}
          accessibilityLabel={t('trades:propose.a11y', { name: data.displayName })}
          variant="secondary"
          onPress={() => navigation.navigate('TradeComposer', { partnerId: data.id })}
        />
      </View>
    );
  }

  return <ProfileView userId={userId} action={action} />;
}
