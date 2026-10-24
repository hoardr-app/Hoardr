import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Text } from '@shared/components';
import { useTheme } from '@shared/theme/ThemeProvider';
import { PRIORITIES, type WishlistPriority } from '../api';

export function PriorityPicker({ value, onChange }: { value: WishlistPriority; onChange: (value: WishlistPriority) => void }) {
  const theme = useTheme();
  const { t } = useTranslation('wishlist');
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant="caption" color="secondary">
        {t('priority.label')}
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t('priority.label')}>
        {PRIORITIES.map(p => (
          <Chip key={p} label={t(`priority.${p}`)} selected={value === p} onPress={() => onChange(p)} />
        ))}
      </View>
    </View>
  );
}
