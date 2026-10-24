import React from 'react';
import { Pressable, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Text } from './Text';

const STARS = [1, 2, 3, 4, 5] as const;
const MIN_TOUCH = 44;

function Stars({ filled, size }: { filled: number; size: number }) {
  const theme = useTheme();
  return (
    <>
      {STARS.map(n => (
        <Star
          key={n}
          size={size}
          color={n <= filled ? theme.colors.warning : theme.colors.textSecondary}
          fill={n <= filled ? theme.colors.warning : 'transparent'}
        />
      ))}
    </>
  );
}

export type StarRatingProps = {
  /** Average rating 1-5 (any precision), or null when there are no ratings. */
  value: number | null;
  /** Number of ratings behind the average; shown as "(12)". */
  count?: number;
  size?: number;
};

/** A read-only rating: stars (rounded to whole ones), the value and the count — one element for screen readers. */
export function StarRating({ value, count, size = 14 }: StarRatingProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');

  if (value == null) {
    return (
      <Text variant="caption" color="secondary">
        {t('rating.none')}
      </Text>
    );
  }
  const shown = value.toFixed(1);
  return (
    <View
      accessible
      accessibilityLabel={t('rating.summary', { value: shown, count: count ?? 1 })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs }}>
      <Stars filled={Math.round(value)} size={size} />
      <Text variant="caption" style={{ marginLeft: theme.spacing.xs, fontWeight: theme.typography.weights.medium }}>
        {shown}
      </Text>
      {count != null ? (
        <Text variant="caption" color="secondary">
          ({count})
        </Text>
      ) : null}
    </View>
  );
}

export type StarRatingInputProps = {
  value: number | null;
  onChange: (value: number) => void;
  /** What's being rated, read out by screen readers. */
  label?: string;
  disabled?: boolean;
};

/**
 * Pick 1-5 stars by tapping. For screen readers it's a single adjustable
 * control (swipe up/down), so nobody has to find five tiny buttons.
 */
export function StarRatingInput({ value, onChange, label, disabled = false }: StarRatingInputProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const set = (next: number) => {
    if (!disabled && next !== value) onChange(next);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label ?? t('rating.input')}
      accessibilityValue={{ min: 1, max: 5, now: value ?? undefined, text: value ? t('rating.stars', { count: value }) : t('rating.notSet') }}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => {
        if (e.nativeEvent.actionName === 'increment') set(Math.min(5, (value ?? 0) + 1));
        if (e.nativeEvent.actionName === 'decrement') set(Math.max(1, (value ?? 2) - 1));
      }}
      style={{ flexDirection: 'row', opacity: disabled ? 0.6 : 1 }}>
      {STARS.map(n => (
        <Pressable
          key={n}
          testID={`star-${n}`}
          onPress={() => set(n)}
          disabled={disabled}
          importantForAccessibility="no"
          accessibilityElementsHidden
          style={{ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}>
          <Star
            size={32}
            color={value != null && n <= value ? theme.colors.warning : theme.colors.textSecondary}
            fill={value != null && n <= value ? theme.colors.warning : 'transparent'}
          />
        </Pressable>
      ))}
    </View>
  );
}
