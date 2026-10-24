import React from 'react';
import { Image, View } from 'react-native';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Text } from './Text';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

const PIXELS: Record<AvatarSize, number> = { sm: 28, md: 40, lg: 64, xl: 96 };
const INITIALS_TEXT: Record<AvatarSize, 'caption' | 'body' | 'title' | 'heading'> = {
  sm: 'caption',
  md: 'body',
  lg: 'title',
  xl: 'heading',
};

export type AvatarProps = {
  /** Null when the user has none, or it hasn't passed moderation yet. */
  uri?: string | null;
  /** The user's display name: initials fallback. */
  name: string;
  size?: AvatarSize;
};

/** "Mira K." -> "MK", "jonas" -> "J". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 1);
  return letters.map(w => Array.from(w)[0]?.toUpperCase() ?? '').join('') || '?';
}

/**
 * A user's round photo, or their initials when there isn't one. Decorative:
 * it always sits next to the name, so screen readers skip it.
 */
export function Avatar({ uri, name, size = 'md' }: AvatarProps) {
  const theme = useTheme();
  const px = PIXELS[size];
  const circle = { width: px, height: px, borderRadius: px / 2 } as const;
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

  if (uri) {
    return (
      <Image
        {...hidden}
        testID="avatar-image"
        source={{ uri }}
        style={[circle, { backgroundColor: theme.colors.border }]}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View {...hidden} style={[circle, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.brand }]}>
      <Text variant={INITIALS_TEXT[size]} color="inverse" style={{ fontWeight: theme.typography.weights.bold }}>
        {initials(name)}
      </Text>
    </View>
  );
}
