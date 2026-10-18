import React from 'react';
import { View, ViewProps } from 'react-native';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Text } from './Text';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

export type BadgeProps = Omit<ViewProps, 'children'> & {
  label: string;
  tone?: BadgeTone;
};

export function Badge({ label, tone = 'neutral', style, ...rest }: BadgeProps) {
  const theme = useTheme();
  const colorFor: Record<BadgeTone, string> = {
    neutral: theme.colors.textSecondary,
    brand: theme.colors.brand,
    success: theme.colors.success,
    warning: theme.colors.warning,
    danger: theme.colors.danger,
  };
  const color = colorFor[tone];

  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          borderRadius: theme.radii.pill,
          borderWidth: 1,
          borderColor: color,
          paddingVertical: theme.spacing.xxs,
          paddingHorizontal: theme.spacing.sm,
        },
        style,
      ]}
      {...rest}>
      <Text variant="caption" style={{ color, fontWeight: theme.typography.weights.medium }}>
        {label}
      </Text>
    </View>
  );
}
