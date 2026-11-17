import React from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Badge, InfiniteList } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { UserRow } from '@features/profile/components/UserRow';
import { UserListSkeleton } from '@features/profile/components/UserListSkeleton';
import { useGroupMembers } from '../api';

type Props = NativeStackScreenProps<RootStackParamList, 'GroupMembers'>;

/** Who's in a group — the person who started it first. */
export function GroupMembersScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('groups');
  const members = useGroupMembers(route.params.groupId);

  return (
    <InfiniteList
      query={members}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm }}
      renderItem={({ item }) => (
        <View>
          <UserRow user={item} onPress={() => navigation.push('UserProfile', { userId: item.id })} />
          {item.role === 'owner' ? <Badge label={t('members.owner')} tone="brand" style={{ marginLeft: 52, marginBottom: theme.spacing.sm }} /> : null}
        </View>
      )}
      skeleton={<UserListSkeleton />}
      empty={{ title: t('members.empty') }}
    />
  );
}
