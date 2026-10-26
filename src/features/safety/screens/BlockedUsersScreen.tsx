import React from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, InfiniteList, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { RootStackParamList } from '@app/navigation/RootNavigator';
import { UserListSkeleton } from '@features/profile/components/UserListSkeleton';
import { useBlockedUsers } from '../api';
import { useBlockActions } from '../useBlockActions';

type Props = NativeStackScreenProps<RootStackParamList, 'BlockedUsers'>;

/** Everyone you've blocked, each with Unblock. (Their profiles still open from here.) */
export function BlockedUsersScreen({ navigation }: Props) {
  const theme = useTheme();
  const { t } = useTranslation('safety');
  const blocked = useBlockedUsers();
  const { unblock, isPending } = useBlockActions();

  return (
    <InfiniteList
      query={blocked}
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
      renderItem={({ item }) => (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          <Avatar uri={item.avatarUrl} name={item.displayName} />
          <Text
            style={{ flex: 1, fontWeight: theme.typography.weights.bold }}
            numberOfLines={1}
            onPress={() => navigation.push('UserProfile', { userId: item.id })}>
            {item.displayName}
          </Text>
          <View>
            <Button
              label={t('block.unblock')}
              accessibilityLabel={t('block.unblockA11y', { name: item.displayName })}
              variant="secondary"
              disabled={isPending}
              onPress={() => unblock(item.id)}
            />
          </View>
        </Card>
      )}
      skeleton={<UserListSkeleton />}
      empty={{ title: t('block.listEmptyTitle'), message: t('block.listEmptyMessage') }}
    />
  );
}
