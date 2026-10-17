import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Text } from './Text';

export function PlaceholderScreen({ title, subtitle }: { title: string; subtitle: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: theme.spacing.xl,
        gap: theme.spacing.sm,
        backgroundColor: theme.colors.background,
      }}>
      <Text variant="title">{title}</Text>
      <Text color="secondary">{subtitle}</Text>
    </View>
  );
}
