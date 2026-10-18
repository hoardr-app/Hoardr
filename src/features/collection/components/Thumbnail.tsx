import React from 'react';
import { Image, View } from 'react-native';
import { Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';

/** A photo, or the label's initial on a tinted tile when there isn't one. */
export function Thumbnail({ uri, label, size }: { uri?: string | null; label: string; size: number | '100%' }) {
  const theme = useTheme();
  const box = { width: size, aspectRatio: 1, borderRadius: theme.radii.md } as const;

  if (uri) {
    return <Image source={{ uri }} style={[box, { backgroundColor: theme.colors.border }]} accessibilityIgnoresInvertColors />;
  }
  return (
    <View
      style={[box, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Text variant="title" color="secondary">
        {label.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}
