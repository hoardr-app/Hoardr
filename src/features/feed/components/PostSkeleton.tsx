import React from 'react';
import { View } from 'react-native';
import { Card, Skeleton } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';

/** Placeholder cards while the first page of posts loads. */
export function PostSkeleton({ count = 3, label }: { count?: number; label: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }} accessibilityLabel={label}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} style={{ gap: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Skeleton width={40} height={40} radius={20} />
            <Skeleton width="40%" />
          </View>
          <Skeleton width="90%" />
          <Skeleton width="60%" />
        </Card>
      ))}
    </View>
  );
}
