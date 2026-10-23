import React from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useAuthStore } from '@features/auth/store';
import type { UserListEntry } from '../api';
import { FollowButton } from './FollowButton';

/** A person in a follower/following/search list: opens their profile, with a follow toggle (not for yourself). */
export function UserRow({ user, onPress }: { user: UserListEntry; onPress: () => void }) {
  const theme = useTheme();
  const isMe = useAuthStore(s => s.user?.id) === user.id;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={user.displayName}
        onPress={onPress}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <Avatar uri={user.avatarUrl} name={user.displayName} />
        <Text style={{ flex: 1, fontWeight: theme.typography.weights.medium }} numberOfLines={1}>
          {user.displayName}
        </Text>
      </Pressable>
      {isMe ? null : <FollowButton userId={user.id} name={user.displayName} isFollowing={user.isFollowing} />}
    </View>
  );
}
