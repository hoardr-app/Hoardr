import React from 'react';
import { View } from 'react-native';
import { Button, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { useAuthStore } from '@features/auth/store';

export function ProfileScreen() {
  const theme = useTheme();
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);

  return (
    <View style={{ flex: 1, padding: theme.spacing.xl, gap: theme.spacing.md, backgroundColor: theme.colors.background }}>
      <Text variant="heading">{user?.displayName}</Text>
      <Text color="secondary">{user?.email}</Text>
      <View style={{ flex: 1 }} />
      <Button label="Log out" variant="secondary" onPress={() => void signOut()} />
    </View>
  );
}
