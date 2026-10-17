import React from 'react';
import { View, ViewProps } from 'react-native';
import { useTheme } from '@shared/theme/ThemeProvider';

export function Card({ style, ...rest }: ViewProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radii.lg,
          padding: theme.spacing.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
        },
        style,
      ]}
      {...rest}
    />
  );
}
