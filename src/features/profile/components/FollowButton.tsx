import React from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@shared/components';
import { useIsOnline } from '@shared/offline/network';
import { useToggleFollow } from '../api';

type Props = { userId: string; name: string; isFollowing: boolean };

/** Follow / Following toggle. Online-only: explains itself instead of acting when offline. */
export function FollowButton({ userId, name, isFollowing }: Props) {
  const { t } = useTranslation('profile');
  const online = useIsOnline();
  const toggle = useToggleFollow();

  const onPress = () => {
    if (!online) {
      Alert.alert(t('follow.offline'));
      return;
    }
    toggle.mutate({ userId, follow: !isFollowing }, { onError: () => Alert.alert(t('follow.failed')) });
  };

  return (
    <Button
      label={isFollowing ? t('follow.following') : t('follow.follow')}
      accessibilityLabel={isFollowing ? t('follow.unfollowA11y', { name }) : t('follow.followA11y', { name })}
      accessibilityState={{ selected: isFollowing }}
      variant={isFollowing ? 'secondary' : 'primary'}
      onPress={onPress}
    />
  );
}
