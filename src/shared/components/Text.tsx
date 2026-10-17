import React from 'react';
import { Text as RNText, TextProps as RNTextProps } from 'react-native';
import { useTheme } from '@shared/theme/ThemeProvider';

export type TextVariant = 'body' | 'caption' | 'title' | 'heading';

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: 'primary' | 'secondary' | 'brand' | 'danger' | 'success' | 'inverse';
};

const sizeForVariant: Record<TextVariant, 'xs' | 'sm' | 'md' | 'lg' | 'xl'> = {
  caption: 'xs',
  body: 'md',
  title: 'lg',
  heading: 'xl',
};

const weightForVariant: Record<TextVariant, 'regular' | 'medium' | 'bold'> = {
  caption: 'regular',
  body: 'regular',
  title: 'bold',
  heading: 'bold',
};

export function Text({ variant = 'body', color = 'primary', style, ...rest }: TextProps) {
  const theme = useTheme();
  const colorMap = {
    primary: theme.colors.textPrimary,
    secondary: theme.colors.textSecondary,
    brand: theme.colors.brand,
    danger: theme.colors.danger,
    success: theme.colors.success,
    inverse: theme.colors.onBrand,
  };

  return (
    <RNText
      style={[
        {
          color: colorMap[color],
          fontSize: theme.typography.sizes[sizeForVariant[variant]],
          fontWeight: theme.typography.weights[weightForVariant[variant]],
        },
        style,
      ]}
      {...rest}
    />
  );
}
