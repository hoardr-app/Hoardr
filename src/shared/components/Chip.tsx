import React from 'react';
import { Pressable, PressableProps } from 'react-native';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Text } from './Text';

export type ChipProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  selected?: boolean;
};

/** A selectable pill, e.g. one option of a single-choice group. */
export function Chip({ label, selected = false, disabled, ...rest }: ChipProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected, disabled: !!disabled }}
      hitSlop={theme.spacing.xs}
      disabled={disabled}
      style={({ pressed }) => ({
        minHeight: 36,
        justifyContent: 'center',
        borderRadius: theme.radii.pill,
        borderWidth: 1,
        borderColor: selected ? theme.colors.brand : theme.colors.border,
        backgroundColor: selected ? theme.colors.brand : theme.colors.surface,
        paddingHorizontal: theme.spacing.md,
        opacity: disabled ? 0.6 : pressed ? 0.85 : 1,
      })}
      {...rest}>
      <Text color={selected ? 'inverse' : 'primary'} variant="caption" style={{ fontWeight: theme.typography.weights.medium }}>
        {label}
      </Text>
    </Pressable>
  );
}
