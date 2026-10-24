import React, { useLayoutEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { InfiniteList } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { useFollowList } from '../api';
import { UserRow } from '../components/UserRow';
import { UserListSkeleton } from '../components/UserListSkeleton';

type Props = NativeStackScreenProps<RootStackParamList, 'FollowList'>;

export function FollowListScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('profile');
  const { userId, kind } = route.params;
  const list = useFollowList(userId, kind);

  useLayoutEffect(() => {
    navigation.setOptions({ title: kind === 'followers' ? t('titles.followers') : t('titles.following') });
  }, [navigation, kind, t]);

  return (
    <InfiniteList
      query={list}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg }}
      renderItem={({ item }) => <UserRow user={item} onPress={() => navigation.push('UserProfile', { userId: item.id })} />}
      skeleton={<UserListSkeleton />}
      empty={{ title: kind === 'followers' ? t('followList.emptyFollowers') : t('followList.emptyFollowing') }}
    />
  );
}
