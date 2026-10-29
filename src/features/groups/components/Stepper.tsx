import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';

type Step = { label: string; symbol: string; onPress: () => void };

/**
 * A value changed with buttons on either side (e.g. a date: « ‹ Sat, 1 Nov › »).
 * Screen readers get one adjustable control (swipe up / down = the inner
 * steps) instead of four small buttons.
 */
export function Stepper({
  label,
  value,
  before,
  after,
  disabled,
}: {
  label: string;
  value: string;
  /** Outermost first. The last one is the screen reader's "decrement". */
  before: Step[];
  /** Innermost first. The first one is the screen reader's "increment". */
  after: Step[];
  disabled?: boolean;
}) {
  const theme = useTheme();
  const button = (step: Step) => (
    <Pressable
      key={step.label}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      disabled={disabled}
      onPress={step.onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: theme.radii.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}>
      <Text variant="title">{step.symbol}</Text>
    </Pressable>
  );
  const decrement = before[before.length - 1];
  const increment = after[0];

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => (e.nativeEvent.actionName === 'increment' ? increment.onPress() : decrement.onPress())}
        style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
        {before.map(button)}
        <Text style={{ flex: 1, textAlign: 'center', fontWeight: theme.typography.weights.medium }}>{value}</Text>
        {after.map(button)}
      </View>
    </View>
  );
}
