// Placeholder values — swap for the real Figma-derived design tokens once
// Phase 1 (UX/Product Design) is signed off. See docs/FRONTEND_PLAN.md §1.4.

export const palette = {
  neutral0: '#FFFFFF',
  neutral50: '#F7F6F3',
  neutral100: '#ECEAE5',
  neutral300: '#C9C5BC',
  neutral500: '#8A8577',
  neutral700: '#4A4639',
  neutral900: '#211F19',
  brand500: '#B5541A',
  brand600: '#954319',
  success500: '#2E8B57',
  danger500: '#C0392B',
  warning500: '#D4A017',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 4,
  md: 8,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  family: undefined, // use platform default until a custom font is chosen
  sizes: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 32,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    bold: '700' as const,
  },
};

export type ColorScheme = 'light' | 'dark';

export type ThemeColors = {
  background: string;
  surface: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  brand: string;
  onBrand: string;
  success: string;
  danger: string;
  warning: string;
};

export const lightColors: ThemeColors = {
  background: palette.neutral50,
  surface: palette.neutral0,
  border: palette.neutral100,
  textPrimary: palette.neutral900,
  textSecondary: palette.neutral500,
  brand: palette.brand500,
  onBrand: palette.neutral0,
  success: palette.success500,
  danger: palette.danger500,
  warning: palette.warning500,
};

export const darkColors: ThemeColors = {
  background: palette.neutral900,
  surface: palette.neutral700,
  border: palette.neutral700,
  textPrimary: palette.neutral50,
  textSecondary: palette.neutral300,
  brand: palette.brand500,
  onBrand: palette.neutral0,
  success: palette.success500,
  danger: palette.danger500,
  warning: palette.warning500,
};
