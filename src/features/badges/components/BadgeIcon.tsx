import React from 'react';
import { View } from 'react-native';
import { ArrowLeftRight, Library, Lock, MessageCircle, Users, type LucideIcon } from 'lucide-react-native';
import { useTheme } from '@shared/theme/ThemeProvider';
import type { BadgeCategory } from '../api';

const CATEGORY_ICONS: Record<BadgeCategory, LucideIcon> = {
  collecting: Library,
  social: MessageCircle,
  trading: ArrowLeftRight,
  community: Users,
};

const SIZES = { md: 48, lg: 96 } as const;

/**
 * A badge's medallion: its category's icon on the brand colour once earned;
 * muted with a lock until then. Decorative — always shown next to the name.
 */
export function BadgeIcon({ category, earned, size = 'md' }: { category: BadgeCategory; earned: boolean; size?: keyof typeof SIZES }) {
  const theme = useTheme();
  const diameter = SIZES[size];
  const Icon = earned ? CATEGORY_ICONS[category] ?? Library : Lock;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: diameter,
        height: diameter,
        borderRadius: diameter / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: earned ? theme.colors.brand : theme.colors.border,
      }}>
      <Icon color={earned ? theme.colors.onBrand : theme.colors.textSecondary} size={diameter * 0.5} />
    </View>
  );
}
