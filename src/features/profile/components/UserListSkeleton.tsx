import React from 'react';
import { View } from 'react-native';
import { Skeleton } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';

export function UserListSkeleton() {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      {[0, 1, 2, 3].map(i => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
          <Skeleton width={40} height={40} radius={20} />
          <Skeleton width="50%" />
        </View>
      ))}
    </View>
  );
}
