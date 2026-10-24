import React, { useLayoutEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useUserProfile } from '../api';
import { FollowButton } from '../components/FollowButton';
import { ProfileView } from '../components/ProfileView';

type Props = NativeStackScreenProps<RootStackParamList, 'UserProfile'>;

/** Another collector's profile (or your own, reached from a list/post — then with "Edit profile"). */
export function UserProfileScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation(['profile', 'trades']);
  const { userId } = route.params;
  const profile = useUserProfile(userId);
  const data = profile.data;

  useLayoutEffect(() => {
    navigation.setOptions({ title: data?.displayName ?? '' });
  }, [navigation, data?.displayName]);

  const action = !data ? null : data.isMe ? (
    <Button label={t('header.editProfile')} variant="secondary" onPress={() => navigation.navigate('EditProfile')} />
  ) : (
    <View style={{ gap: theme.spacing.sm }}>
      <FollowButton userId={data.id} name={data.displayName} isFollowing={data.isFollowing} />
      {data.isBlocked ? null : (
        <Button
          label={t('trades:propose.button')}
          accessibilityLabel={t('trades:propose.a11y', { name: data.displayName })}
          variant="secondary"
          onPress={() => navigation.navigate('TradeComposer', { partnerId: data.id })}
        />
      )}
    </View>
  );

  return <ProfileView userId={userId} action={action} />;
}
